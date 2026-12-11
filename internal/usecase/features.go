package usecase

import (
	"github.com/OKmeray/chess-engine/internal/domain/engine"
)

const (
	numSquares  = 64
	numFeatures = 20
)

// ExtractTransformerFeatures populates a pre-allocated slice of 1280 floats in [64, 20] layout.
func ExtractTransformerFeatures(pos *engine.Position, out []float32) {
	extractFeatures(pos, out, numFeatures, 1)
}

// ExtractCNNFeatures populates a pre-allocated slice of 1280 floats in [20, 8, 8] layout.
func ExtractCNNFeatures(pos *engine.Position, out []float32) {
	extractFeatures(pos, out, 1, numSquares)
}

// extractFeatures writes feature f of square sq to out[sq*sqStride + f*featStride].
func extractFeatures(pos *engine.Position, out []float32, sqStride, featStride int) {
	_ = out[numSquares*numFeatures-1] // bounds check once, so the loop below needs none

	mirror := pos.SideToMove == engine.Black

	epSq := int(pos.EnPassantSquare)
	if epSq != int(engine.NoSquare) && mirror {
		epSq = (7-epSq/8)*8 + epSq%8
	}

	wsc := float32(0)
	wlc := float32(0)
	bsc := float32(0)
	blc := float32(0)

	if pos.CastlingRights.Has(engine.WhiteShort) {
		wsc = 1.0
	}
	if pos.CastlingRights.Has(engine.WhiteLong) {
		wlc = 1.0
	}
	if pos.CastlingRights.Has(engine.BlackShort) {
		bsc = 1.0
	}
	if pos.CastlingRights.Has(engine.BlackLong) {
		blc = 1.0
	}

	if mirror {
		wsc, wlc, bsc, blc = bsc, blc, wsc, wlc
	}

	halfMoves := uint64(pos.HalfMoves)

	// Count position repetition
	repCount := 0
	limit := min(pos.HalfMoves, len(pos.RepetitionHistory))
	for i := range limit {
		if pos.RepetitionHistory[i] == pos.Hash {
			repCount++
		}
	}
	f12 := float32(0.0)
	f13 := float32(0.0)
	if repCount == 1 {
		f12 = 1.0
	} else if repCount >= 2 {
		f13 = 1.0
	}

	for sq := range numSquares {
		srcSq := sq
		if mirror {
			srcSq = (7-sq/8)*8 + sq%8
		}

		base := sq * sqStride

		// features 0-11: pieces
		for bi := range 12 {
			srcBi := bi
			if mirror {
				srcBi = (bi + 6) % 12
			}

			bb := uint64(pos.Pieces[srcBi])
			if ((bb >> srcSq) & 1) != 0 {
				out[base+bi*featStride] = 1.0
			} else {
				out[base+bi*featStride] = 0.0
			}
		}

		// features 12-13: position repetition
		out[base+12*featStride] = f12
		out[base+13*featStride] = f13

		// features 14-17: castling
		out[base+14*featStride] = wsc
		out[base+15*featStride] = wlc
		out[base+16*featStride] = bsc
		out[base+17*featStride] = blc

		// feature 18: en passant
		if epSq != int(engine.NoSquare) && sq == epSq {
			out[base+18*featStride] = 1.0
		} else {
			out[base+18*featStride] = 0.0
		}

		// feature 19: halfmove binary bit
		if ((halfMoves >> (63 - sq)) & 1) != 0 {
			out[base+19*featStride] = 1.0
		} else {
			out[base+19*featStride] = 0.0
		}
	}
}
