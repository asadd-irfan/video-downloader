# app.py: FINAL ROBUST VERSION with CORRECT DOWNLOADS PATH
from flask import Flask, request, jsonify, send_file
import subprocess, os, tempfile, requests, shutil
from urllib.parse import urlparse
from pathlib import Path

app = Flask(__name__)

# Function to safely fetch remote logo (unchanged)
def fetch_remote(url):
    r = requests.get(url, stream=True, timeout=30)
    if r.status_code != 200:
        return None
    fn = os.path.join(tempfile.gettempdir(), os.path.basename(urlparse(url).path) or "logo.png")
    with open(fn, "wb") as f:
        shutil.copyfileobj(r.raw, f)
    return fn

@app.route("/process", methods=["POST"])
def process():
    j = request.get_json()
    input_path = j.get("input_path")
    text = j.get("text", "")
    logo_path = j.get("logo_path") 
    position = j.get("position", "center-bottom")
    overlay_height_pct = float(j.get("overlay_height_pct", 0.05))

    if not input_path or not os.path.exists(input_path):
        return jsonify({"error": "input file missing"}), 400

    # 1. Resolve Logo Path (unchanged)
    final_logo_path = None
    if logo_path:
        if logo_path.startswith("http"):
            final_logo_path = fetch_remote(logo_path)
        else:
            final_logo_path = logo_path if os.path.exists(logo_path) else None
            
    # ------------------------------------------------------------------------
    # 2. PATH HANDLING FIX: Set Output to Downloads/processed video/
    
    # 2a. Define the new output directory
    downloads_dir = Path.home() / "Downloads" / "processed video"
    
    # 2b. Create the directory if it doesn't exist
    downloads_dir.mkdir(parents=True, exist_ok=True)

    # 2c. Define the full output path
    # Note: Using Path(input_path).name handles file extensions better
    out_filename = f"processed_{Path(input_path).name}"
    out_path = downloads_dir / out_filename
    
    # 2d. Convert to FFmpeg-safe POSIX paths
    input_path_posix = Path(input_path).as_posix()
    logo_path_posix = Path(final_logo_path).as_posix() if final_logo_path else None
    out_path_posix = out_path.as_posix()
    
    # ------------------------------------------------------------------------

    # 3. Position Logic (unchanged)
    if position == "center-bottom":
        text_x = "(w-text_w)/2"
        text_y = "h-(text_h*2)"
        logo_x = "(w-overlay_w)/2"
        logo_y = "h-overlay_h-10"
    else:
        text_x = "10"
        text_y = "h-(text_h*2)"
        logo_x = "10"
        logo_y = "h-overlay_h-10"

    # 4. Filter Construction (unchanged)
    safe_text = text.replace("'", "\\\'")
    fontsize_expr = f"h*{overlay_height_pct}"
    
    drawtext_filter_chain = (
        f"drawtext=text='{safe_text}':x={text_x}:y={text_y}:fontsize={fontsize_expr}"
        f":fontcolor=white:box=1:boxcolor=black@0.5[v_final]" 
    )
    
    # 5. Build FFmpeg Command (unchanged logic)
    if logo_path_posix:
        # Use -filter_complex for logo and text
        filter_complex = (
            f"[0:v][1:v]overlay={logo_x}:{logo_y}[tmp];" 
            f"[tmp]{drawtext_filter_chain}"              
        )

        cmd = [
            "ffmpeg", "-y", 
            "-i", f'"{input_path_posix}"', 
            "-i", f'"{logo_path_posix}"', 
            "-filter_complex", filter_complex,
            "-map", "[v_final]",           
            "-c:a", "copy",
            f'"{out_path_posix}"'
        ]
    else:
        # Text only case: Use -vf (simple filter)
        drawtext_filter_vf = drawtext_filter_chain.replace("[v_final]", "")
        cmd = [
            "ffmpeg", "-y", 
            "-i", f'"{input_path_posix}"', 
            "-vf", drawtext_filter_vf, 
            "-c:a", "copy",
            f'"{out_path_posix}"'
        ]
    
    # 6. Execute Command (unchanged)
    try:
        full_command = " ".join(cmd)
        print(f"[INFO] Running FFmpeg command: {full_command}")
        
        subprocess.check_output(full_command, stderr=subprocess.STDOUT, shell=True)
        
    except subprocess.CalledProcessError as e:
        error_output = e.output.decode(errors="ignore")
        print("========== FFMPEG ERROR ==========")
        print(f"Command: {full_command}")
        print(error_output)
        print("==================================")
        return jsonify({
            "error": "ffmpeg failed", 
            "cmd": full_command,
            "output": error_output
        }), 500

    return jsonify({"output_path": str(out_path)})

# optional download endpoint (removed as files are saved directly to Downloads)
# @app.route("/download/<name>")
# def download(name):
#     # ... (This endpoint is no longer strictly necessary if files are saved directly)
#     pass 

if __name__ == "__main__":
    app.run(port=5001, debug=True)