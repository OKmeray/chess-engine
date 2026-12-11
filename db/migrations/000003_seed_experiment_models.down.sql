DELETE FROM models
WHERE name IN (
    'transformer_l_30m_h4',
    'transformer_m_30m_h1',
    'transformer_m_30m_h2',
    'transformer_m_30m_h4',
    'transformer_m_30m_h8',
    'transformer_m_30m_h16',
    'transformer_m_5m_h1',
    'transformer_m_5m_h2',
    'transformer_m_5m_h4',
    'transformer_m_5m_h8',
    'transformer_m_5m_h16',
    'transformer_s_30m_h4',
    'cnn_l_30m_r8_f256',
    'cnn_m_30m_r6_f192',
    'cnn_s_30m_r4_f96'
);
