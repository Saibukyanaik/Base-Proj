---
name: telugu-voice
description: Turn any content (English or Telugu text, a script, notes, a topic) into a spoken Telugu narration MP3 in the free Piper "Venkatesh" male voice. Use when the user asks for a Telugu voice-over, Telugu narration, "Venkatesh voice", or to read/speak content in Telugu.
---

# Telugu voice-over in the Venkatesh voice

The user gives content. You deliver a Telugu narration MP3 spoken by Piper's `te_IN-venkatesh-medium` voice, plus the
Telugu text you used.

## The voice

- **Venkatesh**: male, clear, neutral Telugu newsreader-style voice (Piper `te_IN-venkatesh-medium`, local and free).
- Default speed **1.1** (10% faster than normal, which sounds natural for explainers). Slower for storytelling: `--speed 1.0`.
- Other voices only if the user asks: `--voice maya` or `--voice padmavathi` (female).

## Steps

1. **Write the Telugu narration.** If the content is in English or is notes, write it as natural *spoken* Telugu
   (not a word-for-word translation). Rules:
   - Short sentences, one idea per line. A line = one breath (about 8-15 words).
   - Everyday spoken Telugu, not bookish. Keep technical words that Telugu speakers say in English, written in Telugu
     script: పిస్టన్, సిలిండర్, వాల్వ్, ఇంజిన్, బ్యాటరీ, మొబైల్.
   - Write numbers as Telugu words (ఇరవై ఐదు, not 25), and spell out symbols and short forms.
   - No English letters (the voice reads only Telugu script). No emojis.
   - Keep the meaning and facts of the user's content; do not add claims.
   If the user already gave Telugu text, use it as is (only fix numbers, symbols and English letters).
2. **Show the user the Telugu text** before or with the audio, so they can check the wording.
3. **Save it** one line per row to a `.txt` file (UTF-8), in the scratchpad or the folder the user wants.
4. **Speak it:**
   ```bash
   python3 .claude/skills/telugu-voice/speak.py narration.txt narration.mp3
   # options: --speed 1.0..1.2   --pause 0.35 (seconds between lines)   --voice venkatesh|maya|padmavathi
   ```
   First run installs piper-tts into `~/.cache/telugu-voice/venv` and downloads the voice (~63 MB) from
   huggingface.co. In a cloud session the network must allow `huggingface.co` and `us.aws.cdn.hf.co`.
   Needs `python3` and `ffmpeg`.
5. **Deliver** the MP3 (and mention `narration.mp3.lines.json`, the start/end time of every line, useful for captions).
   Say its length. You cannot listen to audio, so ask the user to listen and say if any word is mispronounced;
   fix a mispronounced word by rewriting it (spell it the way it is said, or use a simpler word) and run again.
