#!/usr/bin/env python3
"""
Données de l'estimation en ligne pour tout Paris et les Hauts-de-Seine.

Le formulaire d'estimation lit d'abord /estimation-rues.json, construit sur les six
arrondissements des pages de prix (src/data/rues.json). Pour toute autre adresse de Paris
ou des Hauts-de-Seine, il charge ici le fichier de son département, seulement à ce moment :
public/donnees/estimation-75.json ou public/donnees/estimation-92.json.

Ces fichiers ne créent aucune page : ils servent au seul calcul de la fourchette, qui
n'est montrée qu'après l'envoi des coordonnées. Mêmes règles que scripts/prix-rues.py :
ventes d'appartements seuls de la DGFiP (scripts/prix-dvf.py), au moins huit ventes par
voie, médiane, premier et neuvième décile, prix par taille, voisinage à moins de 400 m.

Les voies sont nommées et situées par la Base Adresse Nationale, comme celles que le
visiteur tape : la clé de chaque voie est son nom officiel, suivi du code postal (de
l'arrondissement pour Paris, 75116 compté avec 75016).

Usage : python3 scripts/estimation-etendue.py
"""
import csv
import importlib.util
import io
import json
import math
import sys
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / 'public' / 'donnees'
ANNEES = ('2024', '2025', '2026')
VENTES_MINIMUM = 8
RAYON = 400
MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre',
        'novembre', 'décembre']


def charger(nom, fichier):
    spec = importlib.util.spec_from_file_location(nom, RACINE / 'scripts' / fichier)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


prix_dvf = charger('prix_dvf', 'prix-dvf.py')
prix_rues = charger('prix_rues', 'prix-rues.py')
quantile = prix_dvf.quantile


def zone(ligne):
    """Code postal retenu : l'arrondissement pour Paris, le code postal de la vente pour les Hauts-de-Seine."""
    departement = ligne['Code departement']
    if departement == '75':
        commune = ligne['Code commune']
        return f'750{commune[-2:]}' if commune.isdigit() and 101 <= int(commune) <= 120 else None
    if departement == '92':
        code = ligne['Code postal'].split('.')[0].strip()
        return code.zfill(5) if code.isdigit() and code.startswith('92') else None
    return None


CACHE_GEO = prix_dvf.CACHE / 'geocodage-voies.json'
# Géocodeur de la Géoplateforme de l'IGN, qui sert la Base Adresse Nationale (successeur d'api-adresse.data.gouv.fr).
GEOCODEUR = 'https://data.geopf.fr/geocodage/search/csv'
LOT = 300


def geocoder_voies(voies):
    """
    Nom officiel, ville et position de chaque voie, par la Base Adresse Nationale, par lots de
    trois cents. Les réponses sont gardées dans .cache : une reprise ne redemande que le reste.
    """
    connus = json.loads(CACHE_GEO.read_text(encoding='utf-8')) if CACHE_GEO.exists() else {}
    resultats = {}
    for nom, code in voies:
        trouve = connus.get(f'{nom}|{code}')
        if trouve:
            resultats[(nom, code)] = trouve
    liste = sorted(v for v in voies if f'{v[0]}|{v[1]}' not in connus)
    for debut in range(0, len(liste), LOT):
        lot = liste[debut:debut + LOT]
        tampon = io.StringIO()
        ecrivain = csv.writer(tampon)
        ecrivain.writerow(['voie', 'cp'])
        for nom, code in lot:
            ecrivain.writerow([nom, code])
        limite = '----trudaines'
        corps = (f'--{limite}\r\nContent-Disposition: form-data; name="columns"\r\n\r\nvoie\r\n'
                 f'--{limite}\r\nContent-Disposition: form-data; name="columns"\r\n\r\ncp\r\n'
                 f'--{limite}\r\nContent-Disposition: form-data; name="data"; filename="voies.csv"\r\n'
                 f'Content-Type: text/csv\r\n\r\n').encode() + tampon.getvalue().encode() + f'\r\n--{limite}--\r\n'.encode()
        requete = urllib.request.Request(
            GEOCODEUR, data=corps,
            headers={'Content-Type': f'multipart/form-data; boundary={limite}'})
        reponse = prix_dvf.lire(requete).decode('utf-8')
        for nom, code in lot:
            connus[f'{nom}|{code}'] = None
        for ligne in csv.DictReader(io.StringIO(reponse)):
            cle = (ligne['voie'], ligne['cp'])
            code_trouve = ligne.get('result_postcode') or ''
            # Même département, une voie ou une adresse, un score suffisant : sinon la voie garde le nom du fichier foncier.
            if (ligne.get('longitude') and float(ligne.get('result_score') or 0) >= 0.6
                    and code_trouve[:2] == ligne['cp'][:2]
                    and ligne.get('result_type') in ('street', 'housenumber')):
                resultats[cle] = connus[f'{cle[0]}|{cle[1]}'] = {
                    'nom': ligne.get('result_street') or ligne.get('result_name'),
                    'ville': ligne.get('result_city', ''),
                    'lon': float(ligne['longitude']),
                    'lat': float(ligne['latitude']),
                }
        CACHE_GEO.write_text(json.dumps(connus, ensure_ascii=False), encoding='utf-8')
        print(f'  {min(debut + LOT, len(liste))} / {len(liste)} voies géocodées', file=sys.stderr)
    return resultats


def typologies(lot, minimum):
    par_piece = defaultdict(list)
    for v in lot:
        par_piece[min(v['pieces'], 4)].append(v)
    sortie = []
    for cle in sorted(par_piece):
        groupe = par_piece[cle]
        if len(groupe) < minimum:
            continue
        sortie.append({
            'pieces': cle,
            'ventes': len(groupe),
            'surface': round(quantile(sorted(v['surface'] for v in groupe), 0.5)),
            'mediane': round(quantile(sorted(v['prix_m2'] for v in groupe), 0.5) / 10) * 10,
            'prix': round(quantile(sorted(v['valeur'] for v in groupe), 0.5) / 1000) * 1000,
        })
    return sortie


def mediane_ponderee(lignes):
    """Médiane pondérée interpolée, la même que medianePonderee (src/lib/rues.ts)."""
    triees = sorted((l for l in lignes if l[1] > 0), key=lambda l: l[0])
    if not triees:
        return 0
    total = sum(p for _, p in triees)
    cumul, points = 0, []
    for valeur, poids in triees:
        points.append(((cumul + poids / 2) / total, valeur))
        cumul += poids
    if 0.5 <= points[0][0]:
        return points[0][1]
    for i in range(1, len(points)):
        if points[i][0] >= 0.5:
            (pa, va), (pb, vb) = points[i - 1], points[i]
            return va + (0.5 - pa) / (pb - pa) * (vb - va)
    return points[-1][1]


def coherente(t):
    return t['surface'] > 0 and t['mediane'] > 0 and abs(t['prix'] / t['surface'] / t['mediane'] - 1) <= 0.3


def tailles_du_voisinage(liste, minimum=20):
    """Prix par taille d'un groupe de voies, comme typologiesDesRues (src/lib/rues.ts)."""
    par_taille = defaultdict(list)
    for rue in liste:
        for t in rue['typologies']:
            if coherente(t):
                par_taille[t['pieces']].append(t)
    sortie = {}
    for pieces in sorted(par_taille):
        lignes = par_taille[pieces]
        if sum(t['ventes'] for t in lignes) < minimum:
            continue
        sortie[pieces] = round(mediane_ponderee([(t['mediane'], t['ventes']) for t in lignes]) / 10) * 10
    return sortie


def distance(a, b):
    """Distance approchée en mètres, la même que celle du site (src/pages/estimation-rues.json.ts)."""
    return math.hypot((a['lon'] - b['lon']) * 73_000, (a['lat'] - b['lat']) * 111_000)


def voisinage(rue, grille):
    centre = rue.get('point')
    if not centre:
        return None
    cx, cy = int(centre['lon'] * 100), int(centre['lat'] * 100)
    autour = [r for dx in (-1, 0, 1) for dy in (-1, 0, 1) for r in grille.get((cx + dx, cy + dy), [])
              if r is not rue and distance(centre, r['point']) <= RAYON]
    ventes = sum(r['ventes'] for r in autour)
    if ventes < 30:
        return None
    m = round(mediane_ponderee([(r['mediane'], r['ventes']) for r in autour]) / 10) * 10
    tailles = tailles_du_voisinage([rue] + autour)
    return {
        'm': m,
        'v': ventes,
        'a': round(mediane_ponderee([(r['d1'] / r['mediane'], r['ventes']) for r in autour]), 3),
        'b': round(mediane_ponderee([(r['d9'] / r['mediane'], r['ventes']) for r in autour]), 3),
        't': {str(p): round(med / m, 3) for p, med in tailles.items()},
    }


def resume(lot):
    prix = sorted(v['prix_m2'] for v in lot)
    return {
        'ventes': len(lot),
        'mediane': round(quantile(prix, 0.5) / 10) * 10,
        'd1': round(quantile(prix, 0.1) / 10) * 10,
        'd9': round(quantile(prix, 0.9) / 10) * 10,
        'surface': round(quantile(sorted(v['surface'] for v in lot), 0.5)),
    }


def compact(t):
    return {str(x['pieces']): [x['mediane'], x['ventes']] for x in t}


def main():
    ventes = []
    for annee in ANNEES:
        chemin = prix_dvf.CACHE / f'ValeursFoncieres-{annee}.txt'
        if not chemin.exists():
            chemin, _, _ = prix_dvf.telecharger(annee)
        # Extraction gardée dans .cache, refaite si le fichier foncier change.
        extrait = prix_dvf.CACHE / f'ventes-75-92-{annee}-{chemin.stat().st_size}.json'
        if extrait.exists():
            ventes.extend(json.loads(extrait.read_text(encoding='utf-8')))
            continue
        print(f'lecture de {chemin.name}', file=sys.stderr)
        lues = prix_dvf.ventes_appartements(chemin, selection=zone)
        extrait.write_text(json.dumps(lues, ensure_ascii=False), encoding='utf-8')
        ventes.extend(lues)
    dates = sorted(v['date'] for v in ventes)
    debut, fin = dates[0].split('-'), dates[-1].split('-')
    periode = f'{MOIS[int(debut[1]) - 1]} {debut[0]} à {MOIS[int(fin[1]) - 1]} {fin[0]}'
    print(f'{len(ventes)} ventes retenues, {periode}', file=sys.stderr)

    # Regroupement par voie, sur le nom développé du fichier foncier (scripts/prix-rues.py).
    par_voie = defaultdict(list)
    graphies = defaultdict(Counter)
    for v in ventes:
        nom = v['rue'].strip()
        if not nom or prix_rues.VOIES_ECARTEES.match(nom) or nom.upper().startswith('VC '):
            continue
        joli = prix_rues.capitaliser(nom)
        cle = (v['code_postal'], prix_rues.ardoise(joli))
        par_voie[cle].append(v)
        graphies[cle][joli] += 1

    retenues = {cle: lot for cle, lot in par_voie.items() if len(lot) >= VENTES_MINIMUM}
    noms = {cle: graphies[cle].most_common(1)[0][0] for cle in retenues}
    geo = geocoder_voies({(noms[cle], cle[0]) for cle in retenues})

    rues = []
    villes = defaultdict(Counter)
    for cle, lot in retenues.items():
        code, _ = cle
        trouve = geo.get((noms[cle], code))
        nom = trouve['nom'] if trouve else noms[cle]
        if trouve and trouve['ville']:
            villes[code][trouve['ville']] += 1
        mesures = resume(lot)
        rues.append({
            'cle': f"{prix_rues.ardoise(nom)}-{code}",
            'nom': nom,
            'code': code,
            **mesures,
            'typologies': typologies(lot, 3),
            'point': {'lon': trouve['lon'], 'lat': trouve['lat']} if trouve else None,
        })

    grille = defaultdict(list)
    for rue in rues:
        if rue['point']:
            grille[(int(rue['point']['lon'] * 100), int(rue['point']['lat'] * 100))].append(rue)

    par_zone = defaultdict(list)
    for v in ventes:
        par_zone[v['code_postal']].append(v)

    SORTIE.mkdir(parents=True, exist_ok=True)
    for departement in ('75', '92'):
        zones = {}
        for code in sorted(c for c in par_zone if c.startswith(departement)):
            lot = par_zone[code]
            if len(lot) < 30:
                continue
            if departement == '75':
                n = int(code[-2:])
                nom = f"Paris {n}{'er' if n == 1 else 'e'}"
            else:
                nom = villes[code].most_common(1)[0][0] if villes[code] else lot[0]['ville'].title()
            m = resume(lot)
            zones[code] = {'n': nom, 'v': m['ventes'], 'm': m['mediane'], 'a': m['d1'], 'b': m['d9'],
                           't': compact(typologies(lot, 10))}
        # Deux codes postaux d'une même commune (Meudon et Meudon-la-Forêt) : le code les distingue.
        homonymes = Counter(z['n'] for z in zones.values())
        for code, z in zones.items():
            if homonymes[z['n']] > 1:
                z['n'] = f"{z['n']} ({code})"
        voies = {}
        for rue in sorted((r for r in rues if r['code'].startswith(departement)), key=lambda r: r['cle']):
            # Deux graphies foncières d'une même voie officielle : on garde la mieux mesurée.
            if rue['cle'] in voies and voies[rue['cle']]['v'] >= rue['ventes']:
                continue
            voies[rue['cle']] = {
                'n': rue['nom'], 'v': rue['ventes'], 'm': rue['mediane'], 'a': rue['d1'], 'b': rue['d9'],
                's': rue['surface'], 't': compact(rue['typologies']), 'c': voisinage(rue, grille),
            }
        donnees = {
            'periode': periode,
            'source': 'Demandes de valeurs foncières, DGFiP, data.gouv.fr ; voies situées par la Base Adresse Nationale',
            'zones': zones,
            'voies': voies,
        }
        chemin = SORTIE / f'estimation-{departement}.json'
        chemin.write_text(json.dumps(donnees, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        situees = sum(1 for r in voies.values() if r['c'])
        print(f'{chemin.relative_to(RACINE)} : {len(zones)} zones, {len(voies)} voies '
              f'({situees} avec voisinage), {chemin.stat().st_size // 1024} Ko', file=sys.stderr)


if __name__ == '__main__':
    main()
