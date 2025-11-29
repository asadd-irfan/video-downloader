// App.js (React)
import React, { useState } from "react";

function App() {
  const [csvFile, setCsvFile] = useState(null);
  // const [logoFiles, setLogoFiles] = useState([]);
  const [fontFile, setFontFile] = useState(null);
  const [position, setPosition] = useState("center-bottom");
  const [textSize, setTextSize] = useState(5);
  const [progress, setProgress] = useState([]);
  const [running, setRunning] = useState(false);

  const uploadToPhp = async (file, route) => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch(`http://localhost:8000/${route}`, {
      method: "POST",
      body: fd,
    });
    return res.json();
  };

  const start = async () => {
    if (!csvFile) return alert("Upload CSV first");
    setRunning(true);
    setProgress([]);

    // upload CSV
    const csvRes = await uploadToPhp(csvFile, "upload_csv");
    // upload logos
    // for (let f of logoFiles) {
    //   await uploadToPhp(f, "upload_logo");
    // }
    // upload font
    if (fontFile) await uploadToPhp(fontFile, "upload_font");

    // start orchestrator
    const body = {
      csv_url: csvRes.url,
      text_position: position,
      overlay_height_pct: textSize / 100.0,
    };

    const resp = await fetch("http://localhost:3001/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await resp.json();
    const jobId = data.jobId;
    // poll progress
    const poll = setInterval(async () => {
      const p = await fetch(`http://localhost:3001/progress/${jobId}`).then((r)=>r.json());
      setProgress(p.items || []);
      if (p.done) {
        clearInterval(poll);
        setRunning(false);
        alert("Processing complete");
      }
    }, 2000);
  };

  return (
    <div  className="app-container" >
      <h2>Video Text Overlay (React UI)</h2>

      <div className="form-section">
        <label>CSV (2 columns: url,text):</label><br />
        <input type="file" accept=".csv" onChange={(e)=>setCsvFile(e.target.files[0])} />
     
        {/* <label>Logos (one or many):</label><br />
        <input type="file" multiple accept="image/*" onChange={(e)=>setLogoFiles([...e.target.files])} />
     */}

     
        <label>Font (ttf/otf):</label><br />
        <input type="file" accept=".ttf,.otf" onChange={(e)=>setFontFile(e.target.files[0])} />
   

      <div className="inline-group" style={{ marginTop: 10 }}>
        <label>Position:</label>
        <select value={position} onChange={(e)=>setPosition(e.target.value)}>
          <option value="center-bottom">Center Bottom</option>
          <option value="left-bottom">Left Bottom</option>
        </select>
      </div>

      <div className="inline-group">
        <label>Text size (% of video height):</label>
        <input type="number" value={textSize} onChange={(e)=>setTextSize(e.target.value)} min="0.5" max="50" step="0.5" />
      </div>

      <div className="start-btn" style={{ marginTop: 12 }}>
        <button onClick={start} disabled={running}>Start</button>
      </div>
      </div>

      <div className="progress-section" style={{ marginTop: 20 }}>
        <h4>Progress</h4>
        <div className="progress-box" style={{ background:"#f9f9f9", padding:10, maxHeight:300, overflow:"auto" }}>
          {progress.map((p,i)=>(<div key={i}>{p}</div>))}
        </div>
      </div>
    </div>
  );
}

export default App;
