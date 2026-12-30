#!/usr/bin/env python3
"""Prix au mètre carré des vingt arrondissements, même période et même méthode que src/data/rues.json.

La sélection des ventes est celle de scripts/prix-dvf.py : appartements seuls, un logement par acte,
prix au m² entre 2 000 et 30 000 €. Contrôle : les six arrondissements des pages de rues doivent
donner exactement les chiffres de rues.json, sinon rien n'est écrit.

Fichiers attendus : .cache/dvf/Paris-2024.txt, Paris-2025.txt et Paris-2026.txt, extraits parisiens
des fichiers nationaux (voir la docstring de scripts/marche-paris.py).

    python3 scripts/prix-arrondissements.py
"""
import importlib.util
import json
from collections import defaultdict
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
_spec = importlib.util.spec_from_file_location('prix_dvf', RACINE / 'scripts' / 'prix-dvf.py')
prix_dvf = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(prix_dvf)
prix_dvf.COMMUNES = {f'1{n:02d}': f'750{n:02d}' for n in range(1, 21)}
CACHE = RACINE / '.cache' / 'dvf'
RUES = json.loads((RACINE / 'src' / 'data' / 'rues.json').read_text(encoding='utf-8'))
SORTIE = RACINE / 'src' / 'data' / 'prix-arrondissements.json'
ANNEES = ('2024', '2025', '2026')


def mediane(ventes, cle):
    return prix_dvf.quantile(sorted(v[cle] for v in ventes), 0.5)


def resume(ventes):
    prix = sorted(v['prix_m2'] for v in ventes)
    return {'ventes': len(prix), **{nom: round(prix_dvf.quantile(prix, q)) for nom, q in (('mediane', 0.5), ('d1', 0.1), ('d9', 0.9))}}


def typologies(ventes):
    lignes = []
    for pieces in (1, 2, 3, 4):
        lot = [v for v in ventes if (v['pieces'] == pieces if pieces < 4 else v['pieces'] >= 4)]
        if len(lot) >= 20:
            lignes.append({'pieces': pieces, 'ventes': len(lot), 'surface': round(mediane(lot, 'surface')),
                           'mediane': round(mediane(lot, 'prix_m2') / 10) * 10, 'prix': round(mediane(lot, 'valeur') / 1000) * 1000})
    return lignes


def detail(ventes):
    semestres = defaultdict(list)
    for v in ventes:
        semestres[f"{v['date'][:4]}-S{1 if int(v['date'][5:7]) <= 6 else 2}"].append(v)
    return {**resume(ventes), 'typologies': typologies(ventes), 'semestres': {s: resume(semestres[s]) for s in sorted(semestres)}}


def main():
    ventes = []
    for annee in ANNEES:
        ventes += [v for v in prix_dvf.ventes_appartements(CACHE / f'Paris-{annee}.txt') if v['date'].startswith(annee)]
    par_code = defaultdict(list)
    for v in ventes:
        par_code[v['commune']].append(v)
    arrondissements = {code: detail(par_code[code]) for code in sorted(par_code)}
    for code, attendu in RUES['arrondissements'].items():
        if any(arrondissements[code][c] != attendu[c] for c in ('ventes', 'mediane', 'd1', 'd9')):
            raise SystemExit(f'{code} : chiffres différents de rues.json, rien n’est écrit')
    SORTIE.write_text(json.dumps({
        'source': 'Demandes de valeurs foncières, DGFiP, data.gouv.fr',
        'periode': RUES['periode'], 'millesime': RUES['millesime'],
        'paris': detail(ventes), 'arrondissements': arrondissements,
    }, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'écrit : {SORTIE.relative_to(RACINE)}, {len(ventes)} ventes')


if __name__ == '__main__':
    main()
