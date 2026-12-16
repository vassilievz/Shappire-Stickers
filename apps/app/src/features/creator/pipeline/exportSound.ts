import {
  extractOpusFromMediaFile,
  type ExtractedOpusAudio,
} from '@/services/audio/opusEncoder';

export async function exportStickerSound(input: {
  file: Blob;
  startSec: number;
  endSec: number;
}): Promise<ExtractedOpusAudio> {
  return extractOpusFromMediaFile(input.file, {
    startSec: input.startSec,
    endSec: input.endSec,
    targetBitrateKbps: 32,
  });
}
