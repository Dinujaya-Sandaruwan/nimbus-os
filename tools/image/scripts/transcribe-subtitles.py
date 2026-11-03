# Writes a .srt from a film's own sound, on this computer. For films that come with
# no subtitles. Run with:
#   uv run --with mlx-whisper python -I tools/image/scripts/transcribe-subtitles.py <film> <out.srt>
# The model is fetched once, from Hugging Face. Nothing about the film leaves the machine.
import sys

import mlx_whisper

MODEL = "mlx-community/whisper-small.en-mlx"
film, out = sys.argv[1], sys.argv[2]


def stamp(seconds):
    ms = round(seconds * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


# Without this a film's music sends the model round in circles, repeating a line.
result = mlx_whisper.transcribe(
    film,
    path_or_hf_repo=MODEL,
    language="en",
    condition_on_previous_text=False,
    no_speech_threshold=0.5,
    verbose=None,
)

cues = []
for segment in result["segments"]:
    text = segment["text"].strip()
    if not text or segment.get("no_speech_prob", 0) > 0.8:
        continue
    # A model's guess at a repeat is not worth showing twice.
    if cues and cues[-1][2] == text:
        continue
    cues.append((segment["start"], segment["end"], text))

with open(out, "w", encoding="utf-8") as file:
    for index, (start, end, text) in enumerate(cues, 1):
        file.write(f"{index}\n{stamp(start)} --> {stamp(end)}\n{text}\n\n")

# Counts only: the words stay in the file.
print(f"{len(cues)} subtitles")
