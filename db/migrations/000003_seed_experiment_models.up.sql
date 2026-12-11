TRUNCATE TABLE models RESTART IDENTITY;

INSERT INTO models (name, path, details, is_active) VALUES
(
    'transformer_l_30m_h4',
    'models/transformer_l_30m_h4.onnx',
    '{"name": "transformer_l_30m_h4", "architecture": "Transformer", "mae": 0.1013, "test_top1": 0.51, "test_top5": 0.8982, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 128, "nhead": 4, "num_layers": 6, "feedforward_mult": 4, "dropout": 0.0}}',
    true
),
(
    'transformer_m_30m_h1',
    'models/transformer_m_30m_h1.onnx',
    '{"name": "transformer_m_30m_h1", "architecture": "Transformer", "mae": 0.1305, "test_top1": 0.463, "test_top5": 0.8659, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 1, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_30m_h2',
    'models/transformer_m_30m_h2.onnx',
    '{"name": "transformer_m_30m_h2", "architecture": "Transformer", "mae": 0.1284, "test_top1": 0.4576, "test_top5": 0.8599, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 2, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_30m_h4',
    'models/transformer_m_30m_h4.onnx',
    '{"name": "transformer_m_30m_h4", "architecture": "Transformer", "mae": 0.1247, "test_top1": 0.4721, "test_top5": 0.8715, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 4, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_30m_h8',
    'models/transformer_m_30m_h8.onnx',
    '{"name": "transformer_m_30m_h8", "architecture": "Transformer", "mae": 0.1191, "test_top1": 0.4788, "test_top5": 0.8764, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 8, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_30m_h16',
    'models/transformer_m_30m_h16.onnx',
    '{"name": "transformer_m_30m_h16", "architecture": "Transformer", "mae": 0.1169, "test_top1": 0.4818, "test_top5": 0.8777, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 16, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_5m_h1',
    'models/transformer_m_5m_h1.onnx',
    '{"name": "transformer_m_5m_h1", "architecture": "Transformer", "mae": 0.1866, "test_top1": 0.3467, "test_top5": 0.7344, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 5103772, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 1, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_5m_h2',
    'models/transformer_m_5m_h2.onnx',
    '{"name": "transformer_m_5m_h2", "architecture": "Transformer", "mae": 0.1699, "test_top1": 0.3889, "test_top5": 0.7895, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 5103772, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 2, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_5m_h4',
    'models/transformer_m_5m_h4.onnx',
    '{"name": "transformer_m_5m_h4", "architecture": "Transformer", "mae": 0.1656, "test_top1": 0.3965, "test_top5": 0.7993, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 5103772, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 4, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_5m_h8',
    'models/transformer_m_5m_h8.onnx',
    '{"name": "transformer_m_5m_h8", "architecture": "Transformer", "mae": 0.1645, "test_top1": 0.4031, "test_top5": 0.8052, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 5103772, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 8, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_m_5m_h16',
    'models/transformer_m_5m_h16.onnx',
    '{"name": "transformer_m_5m_h16", "architecture": "Transformer", "mae": 0.1568, "test_top1": 0.4141, "test_top5": 0.8193, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 5103772, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 96, "nhead": 16, "num_layers": 4, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'transformer_s_30m_h4',
    'models/transformer_s_30m_h4.onnx',
    '{"name": "transformer_s_30m_h4", "architecture": "Transformer", "mae": 0.1661, "test_top1": 0.3997, "test_top5": 0.8057, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29893257, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "transformer": {"input_dim": 20, "d_model": 64, "nhead": 4, "num_layers": 2, "feedforward_mult": 4, "dropout": 0.0}}',
    false
),
(
    'cnn_l_30m_r8_f256',
    'models/cnn_l_30m_r8_f256.onnx',
    '{"name": "cnn_l_30m_r8_f256", "architecture": "CNN", "mae": 0.1087, "test_top1": 0.4862, "test_top5": 0.8844, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29887474, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "cnn": {"filters": 256, "res_blocks": 8, "se_blocks": true}}',
    false
),
(
    'cnn_m_30m_r6_f192',
    'models/cnn_m_30m_r6_f192.onnx',
    '{"name": "cnn_m_30m_r6_f192", "architecture": "CNN", "mae": 0.1219, "test_top1": 0.4684, "test_top5": 0.87, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29887474, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "cnn": {"filters": 192, "res_blocks": 6, "se_blocks": true}}',
    false
),
(
    'cnn_s_30m_r4_f96',
    'models/cnn_s_30m_r4_f96.onnx',
    '{"name": "cnn_s_30m_r4_f96", "architecture": "CNN", "mae": 0.1502, "test_top1": 0.4219, "test_top5": 0.8292, "training_meta": {"batch_size": 1024, "epochs": 3, "max_lr": 0.001, "min_lr": 0.00005, "dataset_size": 29887474, "validation_split": 0.1, "weight_decay": 0.0, "label_smoothing": 0.02}, "cnn": {"filters": 96, "res_blocks": 4, "se_blocks": true}}',
    false
)
ON CONFLICT (name) DO UPDATE SET
    path = EXCLUDED.path,
    details = EXCLUDED.details,
    is_active = EXCLUDED.is_active;
