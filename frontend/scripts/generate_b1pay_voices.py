"""Generate the Mongolian voice lines for the B1Pay demo POS.

Browsers ship no Mongolian text-to-speech voice, so the POS plays pre-made MP3 files from
frontend/public/b1pay/voice/<line>.mp3. This script makes them with Microsoft's neural
Mongolian voices through the `edge-tts` package (needs internet, no API key).

    pip install edge-tts
    python scripts/generate_b1pay_voices.py              # female voice (Yesui)
    python scripts/generate_b1pay_voices.py --voice mn-MN-BataaNeural   # male voice

Keep LINES in sync with VOICE_LINES in src/features/b1pay/pos/voice.ts.
Any other MP3 with the same file names (for example a team member's own recording) works too.
"""
import argparse
import asyncio
from pathlib import Path

LINES = {
    "place_palm": "Алгаа камерт харуулна уу.",
    "look_camera": "Камер луу харна уу.",
    "success": "Төлбөр амжилттай.",
    "insufficient": "Үлдэгдэл хүрэлцэхгүй байна.",
    "not_recognized": "Таныг таньж чадсангүй. Дахин оролдоно уу.",
    "pin_required": "ПИН кодоо оруулна уу.",
    "failed": "Төлбөр амжилтгүй боллоо.",
    "expired": "Хугацаа дууслаа. Дахин эхлүүлнэ үү.",
}

OUT = Path(__file__).resolve().parent.parent / "public" / "b1pay" / "voice"


async def main(voice: str, rate: str) -> None:
    import edge_tts  # imported here so --help works without the package

    OUT.mkdir(parents=True, exist_ok=True)
    for name, text in LINES.items():
        target = OUT / f"{name}.mp3"
        await edge_tts.Communicate(text, voice, rate=rate).save(str(target))
        print(f"wrote {target.relative_to(OUT.parent.parent.parent)}  ({text})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--voice", default="mn-MN-YesuiNeural", help="mn-MN-YesuiNeural (female) or mn-MN-BataaNeural (male)")
    parser.add_argument("--rate", default="+0%", help="speaking speed, e.g. -10%% or +10%%")
    args = parser.parse_args()
    asyncio.run(main(args.voice, args.rate))
