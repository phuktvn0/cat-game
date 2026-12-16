"""Export camera renders from build_crew.py for the four original crew slots."""
from pathlib import Path
from PIL import Image
import argparse

def export(source, dest, size):
    with Image.open(source) as original:
        image = original.convert("RGBA")
    image = image.crop(image.getchannel("A").point(lambda a: 255 if a > 9 else 0).getbbox())
    width, height = size
    image.thumbnail((width - 4, height - 4), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", size)
    canvas.alpha_composite(image, ((width-image.width)//2,height-image.height-2))
    dest.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(dest, "WEBP", quality=90, method=6, exact=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("render_path", type=Path)
    source = parser.parse_args().render_path
    dest = Path(__file__).resolve().parents[1]/"public/assets/blender-redesign/halls"
    for name,size in {"cat-carry": (131,190), "cat-gift": (140,190), "cat-cart": (150,190), "cat-scan": (143,190)}.items():
        export(source/f"{name}.png",dest/f"{name}.webp",size)
