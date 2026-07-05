from PIL import Image
import sys

def make_white_logo(input_path, output_path, bg_threshold=235):
    """
    Takes a logo on a white/near-white background and produces a solid white
    silhouette on a transparent background. Anything that isn't background
    becomes fully opaque white; only true edge/anti-aliasing pixels get partial
    alpha, so the result reads as a clean white mark rather than a faded gray one.
    """
    img = Image.open(input_path).convert("RGBA")
    pixels = list(img.getdata())

    new_pixels = []
    for r, g, b, a in pixels:
        darkness = 255 - min(r, g, b)  # 0 = white/background, 255 = pure black ink

        if darkness < 15:
            alpha = 0
        else:
            # Aggressively push mid-tones to fully opaque; only keep a thin
            # anti-aliased gradient near the background threshold.
            alpha = min(255, int(darkness * 4))

        new_pixels.append((255, 255, 255, min(alpha, a) if a < 255 else alpha))

    img.putdata(new_pixels)
    img.save(output_path)
    print(f"Saved {output_path}")

make_white_logo("public/images/softbank-logo.png", "public/images/softbank-logo-white.png")
make_white_logo("public/images/aist-logo.png", "public/images/aist-logo-white.png")
