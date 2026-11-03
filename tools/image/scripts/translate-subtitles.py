# Turns an English .srt into a Sinhala one, on this computer, with Meta's NLLB model.
# The result is a machine's translation: it follows the sense, not the craft of a person's.
# Run with:
#   uv run --with 'transformers>=4.50,<5' --with torch --with sentencepiece --with ctranslate2 \
#     python -I tools/image/scripts/translate-subtitles.py <in.en.srt> <out.si.srt>
# The model is fetched once, from Hugging Face. Nothing about the film leaves the machine.
# Stopped halfway, it picks up from where <out>.partial got to.
#
# The model runs through CTranslate2 at 8-bit on the CPU: on a computer with 8 GB of memory the
# full model on the GPU fills swap and stalls, and even at its best would take hours for a film.
import os
import re
import sys

import ctranslate2
from transformers import AutoTokenizer

MODEL = "facebook/nllb-200-distilled-600M"
CONVERTED = os.path.expanduser("~/.cache/pepol-os/nllb-200-distilled-600M-int8")
TARGET = "sin_Sinh"
BATCH = 16
source, out = sys.argv[1], sys.argv[2]
partial = out + ".partial"


def read_cues(path):
    with open(path, encoding="utf-8-sig") as file:
        blocks = re.split(r"\n\s*\n", file.read().strip())
    cues = []
    for block in blocks:
        lines = block.splitlines()
        if len(lines) >= 3 and "-->" in lines[1]:
            cues.append((lines[1], " ".join(line.strip() for line in lines[2:])))
    return cues


def speakable(text):
    """A cue without its sound descriptions and speaker names, which only trip the model up."""
    text = re.sub(r"\[[^\]]*\]|\([^)]*\)|♪", " ", text)
    text = re.sub(r"^\s*[-–]?\s*[A-Z][A-Z .']+:\s*", "", text)
    return re.sub(r"\s+", " ", text).strip(" -–")


cues = read_cues(source)
done = []
if os.path.exists(partial):
    with open(partial, encoding="utf-8") as file:
        done = file.read().split("\n")[:-1]

if not os.path.exists(os.path.join(CONVERTED, "model.bin")):
    ctranslate2.converters.TransformersConverter(MODEL).convert(CONVERTED, quantization="int8", force=True)

tokenizer = AutoTokenizer.from_pretrained(MODEL, src_lang="eng_Latn")
translator = ctranslate2.Translator(CONVERTED, device="cpu", compute_type="int8", intra_threads=4)


def translate(texts):
    tokens = [tokenizer.convert_ids_to_tokens(tokenizer.encode(text, truncation=True, max_length=200)) for text in texts]
    made = translator.translate_batch(
        tokens, target_prefix=[[TARGET]] * len(tokens), beam_size=2, max_decoding_length=120
    )
    return [
        tokenizer.decode(tokenizer.convert_tokens_to_ids(result.hypotheses[0][1:]), skip_special_tokens=True)
        for result in made
    ]


with open(partial, "a", encoding="utf-8") as file:
    for start in range(len(done), len(cues), BATCH):
        texts = [speakable(text) for _, text in cues[start : start + BATCH]]
        wanted = [text for text in texts if text]
        results = iter(translate(wanted) if wanted else [])
        for text in texts:
            line = next(results).replace("\n", " ").strip() if text else ""
            file.write(line + "\n")
            done.append(line)
        file.flush()

with open(out, "w", encoding="utf-8") as file:
    index = 0
    for (time, _), line in zip(cues, done):
        if line:
            index += 1
            file.write(f"{index}\n{time}\n{line}\n\n")
os.remove(partial)

# Counts only: the words stay in the file.
print(f"{index} subtitles")
