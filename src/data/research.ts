// Curated evidence base. Each entry: the citation, a plain-English takeaway, and how the app uses it.
// Links go to a PubMed search for the title so they resolve even if a DOI changes.

export interface Study {
  id: string;
  topic: 'volume' | 'frequency' | 'progression' | 'effort' | 'rest' | 'protein' | 'bodyweight' | 'running' | 'load' | 'concurrent' | 'recovery';
  citation: string;
  title: string;
  takeaway: string;
  appRule: string;
}

export const STUDIES: Study[] = [
  {
    id: 'schoenfeld2017volume',
    topic: 'volume',
    title: 'Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis',
    citation: 'Schoenfeld BJ, Ogborn D, Krieger JW. J Sports Sci. 2017;35(11):1070-1082.',
    takeaway: 'More weekly sets per muscle produce more growth, in a graded way. 10+ weekly sets per muscle beat fewer than 5.',
    appRule: 'Counts hard sets per muscle per week and flags muscles under ~10 sets when the goal is growth.',
  },
  {
    id: 'bazvalle2022volume',
    topic: 'volume',
    title: 'A systematic review of the effects of different resistance training volumes on muscle hypertrophy',
    citation: 'Baz-Valle E, Balsalobre-Fernández C, Alix-Fages C, Santos-Concejero J. J Hum Kinet. 2022;81:199-210.',
    takeaway: 'About 12–20 weekly sets per muscle looks like the most reliable range for growth in trained people; beyond ~20 the extra benefit is unclear.',
    appRule: 'The muscle map colours 10–20 weekly sets as the growth zone and flags more than 20 as very high.',
  },
  {
    id: 'schoenfeld2016frequency',
    topic: 'frequency',
    title: 'Effects of resistance training frequency on measures of muscle hypertrophy: a systematic review and meta-analysis',
    citation: 'Schoenfeld BJ, Ogborn D, Krieger JW. Sports Med. 2016;46(11):1689-1697.',
    takeaway: 'Training each muscle at least twice a week tends to beat once a week for hypertrophy.',
    appRule: 'Full-body A/B sessions hit every major muscle twice a week on a 2-lift week.',
  },
  {
    id: 'plotkin2022progression',
    topic: 'progression',
    title: 'Progressive overload without progressing load? The effects of load or repetition progression on muscular adaptations',
    citation: 'Plotkin D, Coleman M, Van Every D, et al. PeerJ. 2022;10:e14142.',
    takeaway: 'Adding reps and adding load gave similar muscle growth. Both are valid ways to progress.',
    appRule: 'Double progression: build reps to the top of the range, then add the smallest load increment.',
  },
  {
    id: 'refalo2023failure',
    topic: 'effort',
    title: 'Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy: a systematic review with meta-analysis',
    citation: 'Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ. Sports Med. 2023;53(3):649-665.',
    takeaway: 'Sets need to be reasonably close to failure for growth, but going all the way to failure is not required.',
    appRule: 'Targets 1–3 reps in reserve. Sets well below the rep range suggest the load is too heavy.',
  },
  {
    id: 'schoenfeld2016rest',
    topic: 'rest',
    title: 'Longer interset rest periods enhance muscle strength and hypertrophy in resistance-trained men',
    citation: 'Schoenfeld BJ, Pope ZK, Benik FM, et al. J Strength Cond Res. 2016;30(7):1805-1812.',
    takeaway: '3-minute rests beat 1-minute rests for strength and growth on multi-joint lifts.',
    appRule: 'Rest timer defaults: 2–3 min for big lifts, 60–90 s for isolation work.',
  },
  {
    id: 'morton2018protein',
    topic: 'protein',
    title: 'A systematic review, meta-analysis and meta-regression of the effect of protein supplementation on resistance training-induced gains in muscle mass and strength in healthy adults',
    citation: 'Morton RW, Murphy KT, McKellar SR, et al. Br J Sports Med. 2018;52(6):376-384.',
    takeaway: 'Benefits of protein for muscle gain plateau around 1.6 g/kg/day (upper CI ~2.2 g/kg).',
    appRule: 'Protein target 1.6–2.2 g per kg body weight per day.',
  },
  {
    id: 'iraki2019offseason',
    topic: 'bodyweight',
    title: 'Nutrition recommendations for bodybuilders in the off-season: a narrative review',
    citation: 'Iraki J, Fitschen P, Espinar S, Helms E. Sports (Basel). 2019;7(7):154.',
    takeaway: 'A lean gain rate of roughly 0.25–0.5% of body weight per week limits fat gain while building muscle.',
    appRule: 'Compares your weight trend to 0.25–0.5%/week when your goal is building muscle.',
  },
  {
    id: 'helms2014contestprep',
    topic: 'bodyweight',
    title: 'Evidence-based recommendations for natural bodybuilding contest preparation: nutrition and supplementation',
    citation: 'Helms ER, Aragon AA, Fitschen PJ. J Int Soc Sports Nutr. 2014;11:20.',
    takeaway: 'Losing about 0.5–1% of body weight per week helps retain muscle during a fat-loss phase.',
    appRule: 'Compares your weight trend to 0.5–1%/week when your goal is fat loss.',
  },
  {
    id: 'seiler2010tid',
    topic: 'running',
    title: 'What is best practice for training intensity and duration distribution in endurance athletes?',
    citation: 'Seiler S. Int J Sports Physiol Perform. 2010;5(3):276-291.',
    takeaway: 'Successful endurance athletes do roughly 80% of sessions at low intensity and ~20% hard.',
    appRule: 'Flags when fewer than ~70–80% of your recent runs were easy.',
  },
  {
    id: 'gabbett2016paradox',
    topic: 'load',
    title: 'The training-injury prevention paradox: should athletes be training smarter and harder?',
    citation: 'Gabbett TJ. Br J Sports Med. 2016;50(5):273-280.',
    takeaway: 'Rapid spikes in training load relative to what you are used to are linked to higher injury risk. Steady build-ups are protective. (The exact ratio thresholds are debated.)',
    appRule: 'Compares this week’s distance with your 4-week average and warns about sharp spikes.',
  },
  {
    id: 'wilson2012concurrent',
    topic: 'concurrent',
    title: 'Concurrent training: a meta-analysis examining interference of aerobic and resistance exercises',
    citation: 'Wilson JM, Marin PJ, Rhea MR, et al. J Strength Cond Res. 2012;26(8):2293-2307.',
    takeaway: 'Combining endurance and lifting can blunt strength/power gains, more so with high running volume and frequency. Running interferes less than cycling.',
    appRule: 'Spreads runs and lifts apart and flags hard runs right before leg sessions.',
  },
  {
    id: 'petre2021concurrent',
    topic: 'concurrent',
    title: 'Development of maximal dynamic strength during concurrent resistance and endurance training in untrained, moderately trained, and trained individuals: a systematic review and meta-analysis',
    citation: 'Petré H, Hemmingsson E, Rosdahl H, Psilander N. Sports Med. 2021;51(5):991-1010.',
    takeaway: 'Interference with strength is small for untrained/moderately trained people and grows with training status. Same-session concurrent training interferes more.',
    appRule: 'Prefers lifting and running on separate days when availability allows.',
  },
  {
    id: 'dattilo2011sleep',
    topic: 'recovery',
    title: 'Sleep and muscle recovery: endocrinological and molecular basis for a new and promising hypothesis',
    citation: 'Dattilo M, Antunes HKM, Medeiros A, et al. Med Hypotheses. 2011;77(2):220-222.',
    takeaway: 'Sleep debt shifts the hormonal environment toward breakdown and may impair muscle recovery. (Hypothesis paper; supportive, not definitive.)',
    appRule: 'Low sleep or high stress in a check-in → suggests holding loads rather than pushing.',
  },
];

export const STUDY_BY_ID = Object.fromEntries(STUDIES.map((s) => [s.id, s]));

export const pubmedUrl = (s: Study) => `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(s.title)}`;

export function researchMarkdown() {
  return [
    '# Research library (My Personal Trainer)',
    '',
    'Base recommendations on these sources where relevant and cite them by id. You may use other well-established evidence, but say when you do and how confident it is.',
    '',
    ...STUDIES.map((s) => `## [${s.id}] ${s.title}\n${s.citation}\n- Takeaway: ${s.takeaway}\n- How the app applies it: ${s.appRule}\n`),
  ].join('\n');
}
