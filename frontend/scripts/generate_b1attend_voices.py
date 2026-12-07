"""Generate the Mongolian voice lines for the B1Attend classroom terminal (/demo-checkin).

Browsers ship no Mongolian text-to-speech voice, so the terminal plays pre-made MP3 files from
frontend/public/voice/{common,b1attend}/<line>.mp3. Same approach as generate_b1pay_voices.py: Microsoft's
neural Mongolian voices through the `edge-tts` package (needs internet, no API key).

    pip install edge-tts
    python scripts/generate_b1attend_voices.py              # female voice (Yesui)
    python scripts/generate_b1attend_voices.py --voice mn-MN-BataaNeural   # male voice

Keep LINES in sync with VOICE_LINES in src/features/b1attend/checkin/voice.ts.
Any other MP3 with the same file names (for example a team member's own recording) works too.
"""
import argparse
import asyncio
from pathlib import Path

LINES = {
    "place_palm": "Алгаа камерт харуулна уу.",
    "look_camera": "Камер луу харна уу.",
    "checked_in": "Ирц амжилттай бүртгэгдлээ.",
    "late": "Ирц бүртгэгдлээ. Та хоцорсон байна.",
    "already": "Та аль хэдийн бүртгүүлсэн байна.",
    "not_recognized": "Таныг таньж чадсангүй. Дахин оролдоно уу.",
    "not_enrolled": "Та энэ ангийн жагсаалтад байхгүй байна.",
    "closed": "Энэ хичээлийн ирц хаагдсан байна.",
}

VOICE = Path(__file__).resolve().parent.parent / "public" / "voice"
COMMON = {"place_palm", "look_camera", "not_recognized"}  # shared by every terminal, see public/voice/README.md


async def main(voice: str, rate: str) -> None:
    import edge_tts  # imported here so --help works without the package

    for name, text in LINES.items():
        target = VOICE / ("common" if name in COMMON else "b1attend") / f"{name}.mp3"
        target.parent.mkdir(parents=True, exist_ok=True)
        await edge_tts.Communicate(text, voice, rate=rate).save(str(target))
        print(f"wrote {target.relative_to(VOICE.parent.parent)}  ({text})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--voice", default="mn-MN-YesuiNeural", help="mn-MN-YesuiNeural (female) or mn-MN-BataaNeural (male)")
    parser.add_argument("--rate", default="+0%", help="speaking speed, e.g. -10%% or +10%%")
    args = parser.parse_args()
    asyncio.run(main(args.voice, args.rate))
