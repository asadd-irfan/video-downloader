# app.py — SIMPLE WORKING LOGO + TEXT + FULL DEBUG LOGS

from flask import Flask, request, jsonify
import subprocess, os
import sys
from pathlib import Path

app = Flask(__name__)

FFMPEG_PATH = Path("resources") / "bin" / "ffmpeg.exe"


def get_bundled_path():
    if getattr(sys, 'frozen', False):
        return Path(sys._MEIPASS)
    return Path(__file__).parent

@app.route("/process", methods=["POST"])
def process():
    j = request.get_json()
    print("[PAYLOAD RECEIVED for new request]:")
    print(j, "\n")

    input_path = j["input_path"]
    username   = j["text"]
    logo_url  = j["logo_url"]
    font_path  = j["font_path"]

    # AUTO-FIX LOGO  PATHS FOR PACKAGED APP

    bundled_root = get_bundled_path()
    bundled_logos = bundled_root / "uploads" / "logos"

    # Resolve logo
    logo_path = Path(logo_url)

    if not logo_path.exists():
        logo_name = Path(logo_url).name
        logo_path = bundled_logos / logo_name
        print(f"[PROD MODE] Using bundled logo: {logo_path}")
    else:
        print(f"[DEV MODE] Using local logo: {logo_path}")

    if not logo_path.exists():
        return jsonify({"error": f"Logo file not found: {logo_name}"}), 500

    # Prepare output folder
    output_dir = Path.home() / "Downloads" / "processed video"
    output_dir.mkdir(exist_ok=True)

  # for mp4
  #  out_file = output_dir / ("processed_" + Path(input_path).name)
    out_file = output_dir / ("processed_" + Path(input_path).stem + ".mov")

    # font_posix = str(font_path).replace("\\", "/")
    # fontfile_escaped = font_posix.replace(":", "\\:")

    input_posix = Path(input_path).as_posix()
    logo_posix  = str(logo_path).replace("\\", "/")

    # Convert to POSIX for ffmpeg
 #   font_posix = Path(font_path).as_posix().replace(":", r"\:")

    print(f"[PATH] Input Video:  {input_posix}")
    print(f"[PATH] Logo:         {logo_posix}")
    #print(f"[PATH] Font:         {font_posix}")
    print(f"[PATH] Output File:  {out_file.as_posix()}\n")

    # Escape drawtext username
    safe_text = username.replace(":", r"\:").replace("'", r"\'")

    # SIMPLE FILTER
    # filter_complex = (
    #     f"[1:v]scale=50:50[logo];"
    #     f"[0:v][logo]overlay=30:main_h-80[tmp];"
    #     f"[tmp]drawtext=text='{safe_text}':"
    #     f"fontsize=34:fontcolor=white:"
    #     f"x=95:y=main_h-78:"
    #     f"box=1:boxcolor=black@0.55:boxborderw=16[outv]"
    # )

    filter_complex = (
        "[1:v]scale=28:28[logo];"
        "[0:v][logo]overlay=20:main_h-60[tmp];"
        f"[tmp]drawtext=text='{safe_text}':"
        "fontsize=24:"
        "fontcolor=white@0.9:" 
        "x=22+22+10:y=main_h-58[outv]"
    )

    # Build ffmpeg command
    cmd = [
       # "ffmpeg", "-y",
        str(FFMPEG_PATH), "-y", 
        "-i", input_posix,
        "-i", logo_posix,
        "-filter_complex", filter_complex,
        "-map", "[outv]",
        "-map", "0:a?",                     # keep original audio if exists
        "-c:v", "libx264",                  # universal video codec
        "-preset", "medium",                # good speed/quality
        "-crf", "18",                       # excellent quality (18–23 is visually lossless)
        "-pix_fmt", "yuv420p",              # required for maximum compatibility
        "-movflags", "+faststart",          # allows playback while downloading (important for social)
        "-c:a", "aac",                      # universal audio codec
        "-b:a", "192k",                     # good audio quality
        "-f", "mov",                        # force MOV container
        out_file.as_posix()
    ]
    # for mp4
       # cmd = [
        #   "ffmpeg", "-y", 
        #    str(FFMPEG_PATH), "-y", 
         #   "-i", f'"{input_path_posix}"', 
         #   "-vf", drawtext_filter_vf, 
         #   "-c:a", "copy",
         #   f'"{out_path_posix}"'
        # ]

    print("[FFMPEG CMD]:")
    print(" ".join(cmd), "\n")

    # EXECUTE
    try:
        result = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=90,
            shell=False  # MUST be False when passing list args
        )

        print("========== FFMPEG STDOUT ==========")
        print(result.stdout)
        print("===================================\n")

        print("========== FFMPEG STDERR ==========")
        print(result.stderr)
        print("===================================\n")

        if result.returncode != 0:
            print("[ERROR] FFmpeg failed!")
            return jsonify({
                "error": "ffmpeg failed",
                "stdout": result.stdout,
                "stderr": result.stderr,
                "cmd": " ".join(cmd)
            }), 500

        print("[SUCCESS] Output saved:", out_file.as_posix(), "\n")

        return jsonify({"output_path": out_file.as_posix()})

    except Exception as e:
        print("[EXCEPTION] Something crashed:", e)
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    app.run(port=5001, debug=True)
