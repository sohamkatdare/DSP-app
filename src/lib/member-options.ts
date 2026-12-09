export const officerPositions = [
  { value: 'president', label: 'President' },
  { value: 'chancellor', label: 'Chancellor' },
  { value: 'svp', label: 'SVP' },
  { value: 'vp_operations', label: 'VP Operations' },
  { value: 'vp_scholarship', label: 'VP Scholarship' },
  { value: 'vp_marketing', label: 'VP Marketing' },
  { value: 'vp_branding', label: 'VP Branding' },
  { value: 'vp_alumni', label: 'VP Alumni' },
  { value: 'vp_dei', label: 'VP DEI' },
  { value: 'vp_finance', label: 'VP Finance' },
  { value: 'vp_pledge_ed', label: 'VP Pledge Education' },
  { value: 'vp_professional', label: 'VP Professional' },
  { value: 'vp_service', label: 'VP Service' },
  { value: 'fundraising', label: 'Fundraising' },
  { value: 'h&w', label: 'Health & Wellness' },
  { value: 'risk', label: 'Risk' },
  { value: 'social', label: 'Social' },
  { value: 'historian', label: 'Historian' },
] as const;

export const houseOptions = ['Makay', 'Moysello', 'Tienken', 'Valentine'] as const;

export const greekClassNames = [
  'Alpha',
  'Beta',
  'Gamma',
  'Delta',
  'Epsilon',
  'Zeta',
  'Eta',
  'Theta',
  'Iota',
  'Kappa',
  'Lambda',
  'Mu',
  'Nu',
  'Xi',
  'Omicron',
  'Pi',
  'Rho',
  'Sigma',
  'Tau',
  'Upsilon',
  'Phi',
  'Chi',
  'Psi',
  'Omega',
] as const;

export const pledgeClassOptions = [
  ...greekClassNames,
  ...greekClassNames.map((second) => `Alpha ${second}`),
];
