from array import array
from math import exp, pi, sin
from pathlib import Path
import subprocess


RATE = 32000
BEAT = 0.41
MELODY = [
    (64, 1), (64, 1), (64, 2), (64, 1), (64, 1), (64, 2),
    (64, 1), (67, 1), (60, 1.5), (62, .5), (64, 3),
    (65, 1), (65, 1), (65, 1.5), (65, .5), (65, 1), (64, 1), (64, 1), (64, .5),
    (64, .5), (62, 1), (62, 1), (64, 1), (62, 2), (67, 2),
    (64, 1), (64, 1), (64, 2), (64, 1), (64, 1), (64, 2),
    (64, 1), (67, 1), (60, 1.5), (62, .5), (64, 3),
    (65, 1), (65, 1), (65, 1.5), (65, .5), (65, 1), (64, 1), (64, 1), (64, .5),
    (67, .5), (67, 1), (65, 1), (62, 1), (60, 4),
]


def main():
    length = (sum(length for _, length in MELODY) + 2) * BEAT
    samples = array("f", [0]) * int(length * RATE)

    def strike(note, start, level):
        frequency = 440 * 2 ** ((note - 69) / 12)
        offset = int(start * RATE)
        for index in range(min(int(RATE * 1.55), len(samples) - offset)):
            t = index / RATE
            phase = 2 * pi * frequency * t
            attack = min(1, t / 0.009)
            tone = sin(phase) * exp(-t * 4.4)
            tone += 0.37 * sin(phase * 2.006) * exp(-t * 8.6)
            tone += 0.16 * sin(phase * 3.92) * exp(-t * 13)
            samples[offset + index] += attack * level * tone

    beat = 0
    for index, (note, duration) in enumerate(MELODY):
        strike(note + 12, (beat + .24) * BEAT, .27 if index % 3 == 0 else .21)
        strike(note, (beat + .30) * BEAT, .048)
        beat += duration
    destination = Path(__file__).resolve().parents[1] / "miniprogram" / "assets" / "jingle-bells.mp3"
    destination.parent.mkdir(parents=True, exist_ok=True)
    audio = array("h", (round(max(-1, min(1, sample)) * 32767) for sample in samples))
    subprocess.run(
        ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(RATE),
         "-ac", "1", "-i", "pipe:0", "-b:a", "64k", str(destination)],
        input=audio.tobytes(),
        check=True,
    )


if __name__ == "__main__":
    main()
