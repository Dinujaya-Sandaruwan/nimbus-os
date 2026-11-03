# Turns an English .srt into a Sinhala one, on this computer, with Meta's NLLB model.
# The result is a machine's translation: it follows the sense, not the craft of a person's.
# Run with:
#   uv run --with 'transformers>=4.50,<5' --with torch --with sentencepiece \
#     python -I tools/image/scripts/translate-subtitles.py <in.en.srt> <out.si.srt>
# The model is fetched once, from Hugging Face. Nothing about the film leaves the machine.
# Stopped halfway, it picks up from where <out>.partial got to.
import os
import re
import sys

import torch
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

MODEL = "facebook/nllb-200-distilled-600M"
BATCH = 8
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

device = "mps" if torch.backends.mps.is_available() else "cpu"
tokenizer = AutoTokenizer.from_pretrained(MODEL, src_lang="eng_Latn")
model = AutoModelForSeq2SeqLM.from_pretrained(MODEL).to(device)
model.eval()
target = tokenizer.convert_tokens_to_ids("sin_Sinh")

with open(partial, "a", encoding="utf-8") as file:
    for start in range(len(done), len(cues), BATCH):
        texts = [speakable(text) for _, text in cues[start : start + BATCH]]
        wanted = [text for text in texts if text]
        results = iter([])
        if wanted:
            tokens = tokenizer(wanted, return_tensors="pt", padding=True, truncation=True, max_length=200).to(device)
            with torch.no_grad():
                made = model.generate(**tokens, forced_bos_token_id=target, max_new_tokens=120, num_beams=2)
            results = iter(tokenizer.batch_decode(made, skip_special_tokens=True))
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
