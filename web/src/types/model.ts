export interface TrainingMeta {
  batch_size: number
  epochs: number
  max_lr: number
  min_lr: number
  dataset_size: number
  validation_split: number
  weight_decay: number
  label_smoothing?: number
}

export interface CNNDetails {
  filters: number
  res_blocks: number
  se_blocks: boolean
}

export interface TransformerDetails {
  input_dim: number
  d_model: number
  nhead: number
  num_layers: number
  feedforward_mult: number
  dropout: number
}

export interface NNModelDetails {
  name?: string
  architecture?: string
  test_policy?: number
  test_value?: number
  mae?: number
  test_top1?: number
  test_top3?: number
  test_top5?: number
  training_meta?: TrainingMeta
  cnn?: CNNDetails
  transformer?: TransformerDetails
}

export interface NNModel {
  id: number
  name: string
  path: string
  details: NNModelDetails | string
  is_active: boolean
  available: boolean
  created_at: string
}

export interface ModelsResponse {
  data: NNModel[]
  total: number
  limit: number
  skip: number
}
