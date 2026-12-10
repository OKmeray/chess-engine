export interface HomeTimePreset {
  id: string
  category: string
  baseSeconds: number
  incrementSeconds: number
}

/** Eight home-page time presets matching Figure 5.6 of the thesis UI. */
export const HOME_TIME_PRESETS: HomeTimePreset[] = [
  { id: '3+2', category: 'блискавичний контроль', baseSeconds: 180, incrementSeconds: 2 },
  { id: '5+0', category: 'блискавичний контроль', baseSeconds: 300, incrementSeconds: 0 },
  { id: '5+3', category: 'блискавичний контроль', baseSeconds: 300, incrementSeconds: 3 },
  { id: '10+0', category: 'швидкий контроль', baseSeconds: 600, incrementSeconds: 0 },
  { id: '10+10', category: 'швидкий контроль', baseSeconds: 600, incrementSeconds: 10 },
  { id: '15+10', category: 'швидкий контроль', baseSeconds: 900, incrementSeconds: 10 },
  { id: '25+10', category: 'швидкий контроль', baseSeconds: 1500, incrementSeconds: 10 },
  { id: '35+30', category: 'швидкий контроль', baseSeconds: 2100, incrementSeconds: 30 },
]
