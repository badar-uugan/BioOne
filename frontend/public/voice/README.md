# Voice files (BioOne terminals)

MP3, 1 file = 1 line. File name = line key. Browser plays `/voice/<folder>/<key>.mp3`;
if a file is missing the terminal falls back to tones (+ browser voice if one exists).

```
voice/
  common/   lines every product uses (scan prompts, not recognised)
  b1pay/    payment terminal  (/demo-pos)
  b1attend/     classroom terminal (/demo-checkin)
  b1care/   future B1Care (empty)
```
Rule: if a sentence is the same for every product, put it in `common/`. If it names the product's action
(payment, attendance, patient history...), put it in that product's folder.

## common/
| file | text |
|---|---|
| place_palm.mp3 | Алгаа камерт харуулна уу. |
| look_camera.mp3 | Камер луу харна уу. |
| not_recognized.mp3 | Таныг таньж чадсангүй. Дахин оролдоно уу. |
| present.mp3 | Алга эсвэл нүүрээ камерт харуулна уу. *(auto palm/face detection, /demo-pos)* |
| turn_palm.mp3 | Алгаа камер руу эргүүлнэ үү. *(reserved: auto palm/face detection)* |

## b1pay/
| file | text |
|---|---|
| success.mp3 | Төлбөр амжилттай. |
| insufficient.mp3 | Үлдэгдэл хүрэлцэхгүй байна. |
| pin_required.mp3 | ПИН кодоо оруулна уу. |
| failed.mp3 | Төлбөр амжилтгүй боллоо. |
| expired.mp3 | Хугацаа дууслаа. Дахин эхлүүлнэ үү. |

## b1attend/
| file | text |
|---|---|
| checked_in.mp3 | Ирц амжилттай бүртгэгдлээ. |
| late.mp3 | Ирц бүртгэгдлээ. Та хоцорсон байна. |
| already.mp3 | Та аль хэдийн бүртгүүлсэн байна. |
| not_enrolled.mp3 | Та энэ ангийн жагсаалтад байхгүй байна. |
| closed.mp3 | Энэ хичээлийн ирц хаагдсан байна. |

## b1care/ (later)
Example: `history_found.mp3` — Таны өвчтөний түүх олдлоо.

Recommended export settings (ElevenLabs or other): MP3, 44.1 kHz, mono, ~1–3 s, trim leading silence.
