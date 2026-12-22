import donnees from '../data/ventes-coeur.json';
import { rues, periode } from './rues';
import { prix, nombre } from './format';

/**
 * Ventes d'appartements de 500 000 à 1 500 000 €, la gamme des appartements familiaux, dans le 9e
 * et le 18e. Données produites par scripts/ventes-coeur.py, chaque vente réduite à [prix, surface, pièces].
 */
type Vente = [number, number, number];
type Donnees = { plancher: number; plafond: number; arrondissements: Record<string, Vente[]>; voies: Record<string, Vente[]> };
const { plancher, plafond, arrondissements, voies } = donnees as unknown as Donnees;

/** En dessous, une médiane ne veut rien dire : même seuil que les pages de rues. */
const VENTES_MINIMUM = 8;

const quantile = (valeurs: number[], rang: number) => {
  const l = [...valeurs].sort((a, b) => a - b);
  const i = (l.length - 1) * rang;
  const bas = Math.floor(i);
  return l[bas] + (l[Math.ceil(i)] - l[bas]) * (i - bas);
};
const millier = (v: number) => Math.round(v / 1000) * 1000;
const dizaine = (v: number) => Math.round(v / 10) * 10;

export type LigneCoeur = { ventes: number; prix: number; surface: number; m2: number };
const resumer = (l: Vente[]): LigneCoeur => ({
  ventes: l.length,
  prix: millier(quantile(l.map((v) => v[0]), 0.5)),
  surface: Math.round(quantile(l.map((v) => v[1]), 0.5)),
  m2: dizaine(quantile(l.map((v) => v[0] / v[1]), 0.5)),
});

const TRANCHES = [
  { libelle: 'De 500 000 à 750 000 €', min: 500_000, max: 750_000 },
  { libelle: 'De 750 000 € à 1 million', min: 750_000, max: 1_000_000 },
  { libelle: "D'1 million à 1,5 million", min: 1_000_000, max: 1_500_001 },
];

export type VentesCoeur = {
  total: LigneCoeur;
  /** Moitié centrale des ventes, au m². */
  q1: number;
  q3: number;
  tranches: (LigneCoeur & { libelle: string })[];
  voies: (LigneCoeur & { slug: string; nom: string })[];
};

/** Un arrondissement entier (code postal), ou les seules voies d'un quartier (slugs). */
export function ventesCoeur(portee: { codePostal: string } | { slugs: string[] }): VentesCoeur | null {
  const slugs = 'slugs' in portee ? portee.slugs : rues.filter((r) => r.codePostal === portee.codePostal).map((r) => r.slug);
  const lot = 'slugs' in portee ? slugs.flatMap((s) => voies[s] ?? []) : arrondissements[portee.codePostal] ?? [];
  if (lot.length < 30) return null;
  const m2 = lot.map((v) => v[0] / v[1]);
  return {
    total: resumer(lot),
    q1: dizaine(quantile(m2, 0.25)),
    q3: dizaine(quantile(m2, 0.75)),
    tranches: TRANCHES.map((t) => ({ t, l: lot.filter((v) => v[0] >= t.min && v[0] < t.max) }))
      .filter(({ l }) => l.length >= VENTES_MINIMUM)
      .map(({ t, l }) => ({ libelle: t.libelle, ...resumer(l) })),
    voies: slugs
      .filter((s) => (voies[s]?.length ?? 0) >= VENTES_MINIMUM)
      .map((s) => ({ slug: s, nom: rues.find((r) => r.slug === s)!.nom, ...resumer(voies[s]) }))
      .sort((a, b) => b.ventes - a.ventes)
      .slice(0, 8),
  };
}

/** Question des vendeurs d'appartements familiaux, avec la réponse tirée des mêmes ventes que le bloc. */
export function questionCoeur(v: VentesCoeur | null, ou: string) {
  if (!v) return [];
  return [{
    question: `Combien se vend un appartement familial ${ou} ?`,
    reponse: `De ${periode}, ${nombre(v.total.ventes)} appartements se sont vendus entre ${prix(plancher)} et ${prix(plafond)} ${ou}. La vente médiane de cette gamme est un ${nombre(v.total.surface)} m² à ${prix(v.total.prix)}. La moitié de ces ventes se situe entre ${prix(v.q1)} et ${prix(v.q3)} le m² (base DVF de la DGFiP). L'étage, l'ascenseur, l'état et le plan expliquent l'essentiel de l'écart.`,
  }];
}
