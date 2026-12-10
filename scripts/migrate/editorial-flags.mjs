// Editorial facts from the launch review (app repo: docs/review/2026-12-launch/content.md and cms.md)
// that the migration applies on top of the automatic residue/citation checks.

/** The 5 Arabic-source posts have percent-encoded slugs; they get ASCII keys from their EN title. */
export const KEY_OVERRIDES = {
  378: 'anxiety-and-screen-addiction',
  401: 'parent-child-relationship-and-screen-attachment',
  407: 'parental-screen-addiction-effect-on-children',
  421: 'psychological-stress-demographics-and-social-media-use',
  438: 'psychological-stress-and-social-media',
};

/** WP category ids (and the Arabic duplicates) → category keys. */
export const CATEGORY_BY_WP_ID = {
  25: 'screen-exposure',
  26: 'screen-time-alternatives',
  27: 'parental-education',
  28: 'workshops',
  29: 'research-findings',
  53: 'screen-exposure', // إدمان الشاشات (screen addiction)
  58: 'screen-exposure', // التعرض للشاشات (screen exposure)
  59: 'parental-education', // توعية الآباء (parent awareness)
  64: 'research-findings', // دراسات علمية (scientific studies)
};

/** WP permalink category slug (decoded) → category key. The permalink category is WP's primary category. */
export const CATEGORY_BY_PERMALINK = {
  'screen-exposure': 'screen-exposure',
  'screen-time-alternatives': 'screen-time-alternatives',
  'parental-education': 'parental-education',
  'research-findings': 'research-findings',
  workshops: 'workshops',
  'إدمان-الشاشات': 'screen-exposure',
  'التعرض-للشاشات': 'screen-exposure',
  'توعية-الآباء': 'parental-education',
};

/** Draft reasons that apply to every locale of a post (content.md B2, H4, H9, M7, section 7.A.5). */
export const ARTICLE_DRAFT_REASONS = {
  470: 'off-topic and unsupported opening claim (added sugar and creativity, sourced from a nutrition paper); near-duplicate of 472 (content.md B2, H4)',
  472: 'duplicate of les-ecrans-et-la-creativite-des-enfants-comment-en-faire-un-bon-usage (87% overlap) with the same off-topic sugar claim (content.md B2, H4)',
  1114: 'likely hallucinated citation (Madigan et al. 2023 title belongs to Takahashi et al.) and self-contradictory, keyword-stuffed headline (content.md B2)',
  661: 'calls screen addiction a "psychological disorder"; only gaming disorder is a recognised diagnosis (content.md H9)',
  697: 'outdated news item (January 2024 press conference date to verify; omits the April 2024 commission report) (content.md M7)',
  973: 'contains a fabricated-looking testimonial quote ("Claire Martin, mother of two") (content.md 7.A.5)',
  378: 'duplicate: Arabic WP original of anxiete-et-addiction-aux-ecrans (content.md H4)',
  401: 'duplicate: Arabic WP original of role-de-la-relation-parent-enfant-dans-laddiction-des-enfants-aux-ecrans (content.md H4)',
  407: 'duplicate: Arabic WP original of effet-de-laddiction-parentale-aux-ecrans-sur-laddiction-de-leurs-enfants (content.md H4)',
  421: 'duplicate: Arabic WP original of limpact-du-stress-et-des-facteurs-demographiques-sur-lutilisation-des-ecrans-et-des-reseaux-sociaux (content.md H4)',
  438: 'duplicate: Arabic WP original of stress-et-reseaux-sociaux-un-lien-complexe (content.md H4)',
};

/**
 * Duplicate posts → the article that survives (content.md H4, cms.md H4: 301 duplicates to the survivor).
 * Their old URLs (WP permalinks, encoded slugs) redirect to the survivor, which also gets their aliases.
 */
export const DUPLICATE_OF = {
  378: 'anxiete-et-addiction-aux-ecrans',
  401: 'role-de-la-relation-parent-enfant-dans-laddiction-des-enfants-aux-ecrans',
  407: 'effet-de-laddiction-parentale-aux-ecrans-sur-laddiction-de-leurs-enfants',
  421: 'limpact-du-stress-et-des-facteurs-demographiques-sur-lutilisation-des-ecrans-et-des-reseaux-sociaux',
  438: 'stress-et-reseaux-sociaux-un-lien-complexe',
  472: 'les-ecrans-et-la-creativite-des-enfants-comment-en-faire-un-bon-usage',
};

/** Draft reasons for single locale files (content.md H3). */
export const LOCALE_DRAFT_REASONS = {
  '923:ar': 'translation is largely untranslated French (content.md H3)',
  '724:fa': 'translation mixes French and Persian mid-sentence (content.md H3)',
  '505:fa': 'translation has untranslated French headings (content.md H3)',
};

/** Editorial notes that do not by themselves make an article a draft (kept in the migration report). */
export const ARTICLE_NOTES = {
  462: 'cites a reference that returns 404 (medicalresearchjournal.org) (content.md M6)',
  1022: 'inline images were hotlinked from neuroncdn.com (AI writing tool CDN, licence unknown); self-hosted, licence to confirm',
  1110: 'inline images were hotlinked from neuroncdn.com (AI writing tool CDN, licence unknown); self-hosted, licence to confirm; duplicated intro paragraph (cms.md H2)',
};
