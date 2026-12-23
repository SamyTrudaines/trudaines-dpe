#!/usr/bin/env python3
"""
Ventes d'appartements de 500 000 à 1 500 000 €, voie par voie, dans le 9e et le 18e.

C'est la gamme que l'agence vend. Une médiane d'arrondissement, tirée par les studios et les deux
pièces, renseigne mal le propriétaire d'un appartement familial : ces ventes-là se comparent entre
elles. Même extraction et mêmes voies que scripts/prix-rues.py.

Sortie : src/data/ventes-coeur.json, lu par src/lib/ventes-coeur.ts au moment de la construction.
Chaque vente y est réduite à [prix, surface, pièces], sans numéro ni date.

Usage : python3 scripts/ventes-coeur.py
"""
import importlib.util
import json
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
PLANCHER, PLAFOND = 500_000, 1_500_000
CODES = ('75009', '75018')

_spec = importlib.util.spec_from_file_location('prix_rues', RACINE / 'scripts' / 'prix-rues.py')
prix_rues = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(prix_rues)
prix_dvf = prix_rues.prix_dvf


def lire_annee(annee):
    cache = prix_dvf.CACHE / f'ValeursFoncieres-{annee}.txt'
    chemin = cache if cache.exists() else prix_dvf.telecharger(annee)[0]
    return [v for v in prix_dvf.ventes_appartements(chemin) if v['code_postal'] in CODES]


def main():
    with ProcessPoolExecutor(3) as bassin:
        ventes = [v for lot in bassin.map(lire_annee, prix_rues.ANNEES) for v in lot]
    rues = json.loads((RACINE / 'src' / 'data' / 'rues.json').read_text(encoding='utf-8'))
    for code in CODES:
        lues, publiees = sum(v['code_postal'] == code for v in ventes), rues['arrondissements'][code]['ventes']
        if lues != publiees:
            raise SystemExit(f'{code} : {lues} ventes lues, {publiees} dans rues.json. Relancer prix-rues.py d’abord.')

    voies, arrondissements = defaultdict(list), defaultdict(list)
    for v in ventes:
        if not PLANCHER <= v['valeur'] <= PLAFOND:
            continue
        ligne = [v['valeur'], round(v['surface']), v['pieces']]
        arrondissements[v['code_postal']].append(ligne)
        voies[f"{prix_rues.ardoise(prix_rues.capitaliser(v['rue'].strip()))}-{v['code_postal'][-2:]}"].append(ligne)

    sortie = {
        'periode': rues['periode'], 'millesime': rues['millesime'], 'plancher': PLANCHER, 'plafond': PLAFOND,
        'arrondissements': {c: sorted(arrondissements[c]) for c in CODES},
        'voies': {s: sorted(l) for s, l in sorted(voies.items())},
    }
    (RACINE / 'src' / 'data' / 'ventes-coeur.json').write_text(json.dumps(sortie, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print({c: len(l) for c, l in arrondissements.items()}, len(voies), 'voies')


if __name__ == '__main__':
    main()
