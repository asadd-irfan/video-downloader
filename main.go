package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"
	"os/exec" // Import for executing external commands
    
)
// const YT_DLP_PATH = "resources/bin/yt-dlp.exe"
type Req struct {
	URL string `json:"url"`
}

type Resp struct {
	Path string `json:"path"`
	Err  string `json:"err,omitempty"`
}

// 🟢 NEW FUNCTION: getDownloadsDir()
func getDownloadsDir() (string, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return "", err
	}
    
   
	downloadsDir := filepath.Join(home, "Downloads")
    
  //  subDir := filepath.Join(downloadsDir, "video-dl-temp")
    
    // Ensure the directory exists
    if err := os.MkdirAll(downloadsDir, 0755); err != nil {
        return "", err
    }
    
	return downloadsDir, nil
}

// Function to safely execute yt-dlp
func runYtdlp(url string) (string, error) {
	// 🟢 UPDATED: Get the dedicated download directory
	downloadDir, err := getDownloadsDir()
    if err != nil {
        return "", fmt.Errorf("failed to get downloads directory: %w", err)
    }

    // Create a temporary file path for yt-dlp to output to
    // Use a unique name
    tmpName := fmt.Sprintf("video_dl_%d", time.Now().UnixNano())
   // tmpDir := os.TempDir()
    
    // yt-dlp will automatically add the correct extension
    outputPath := filepath.Join(downloadDir, tmpName)

    // Command to execute:
    // yt-dlp -o <output_path> --force-overwrites --recode-video mp4 <URL>
    // -o: specifies the output template (important: use %(title)s.%(ext)s to avoid conflicts)
    // --force-overwrites: overwrite existing files
    // --recode-video mp4: ensure the output is in mp4 format
    // -P: Set the download directory (same as tmpDir)
   cmd := exec.Command("yt-dlp",
    // cmd := exec.Command(YT_DLP_PATH,
        "-P", downloadDir, // Set output directory
        "-o", tmpName + ".%(ext)s", // Output template (it will create e.g. video_dl_123.mp4)
        "--force-overwrites",
        "--recode-video", "mov", // Convert to MP4 if necessary
        url,
    )

    fmt.Println("[INFO] Executing yt-dlp command:", cmd.String())

    // Run the command and capture output/error
    output, err := cmd.CombinedOutput()
    if err != nil {
        return "", fmt.Errorf("yt-dlp failed for URL %s: %w, Output: %s", url, err, string(output))
    }

    // After successful download, we need to find the actual filename created by yt-dlp
    // Since we used -o tmpName.%(ext)s, the file should start with tmpName
    files, err := filepath.Glob(outputPath + ".*")
    if err != nil || len(files) == 0 {
        return "", fmt.Errorf("could not find downloaded file after yt-dlp execution")
    }

    // Return the full path of the downloaded file (e.g., /tmp/video_dl_123.mp4)
    return files[0], nil 
}

func downloadHandler(w http.ResponseWriter, r *http.Request) {
	fmt.Println("[INFO] Received download request")

	var req Req
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		fmt.Println("[ERROR] Failed to decode JSON:", err)
		http.Error(w, "invalid json", 400)
		return
	}

	if req.URL == "" {
		fmt.Println("[ERROR] URL is empty in request")
		http.Error(w, "url required", 400)
		return
	}

fmt.Println("[INFO] Processing URL with yt-dlp:", req.URL)
// *** NEW LOGIC: Use yt-dlp to download the video ***
    finalPath, err := runYtdlp(req.URL)
    if err != nil {
        fmt.Println("[ERROR] yt-dlp download failed:", err)
        // Set HTTP status code to 500 or just return the error in JSON
        json.NewEncoder(w).Encode(Resp{Err: err.Error()})
        return
    }
    // **************************************************

    fmt.Println("[INFO] Download finished successfully:", finalPath)
    json.NewEncoder(w).Encode(Resp{Path: finalPath})
}

/*
	client := http.Client{Timeout: 60 * time.Second}

	// Add User-Agent header
	httpReq, err := http.NewRequest("GET", req.URL, nil)
	if err != nil {
		fmt.Println("[ERROR] Failed to create request:", err)
		json.NewEncoder(w).Encode(Resp{Err: err.Error()})
		return
	}
	httpReq.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64)")

	resp, err := client.Do(httpReq)
	if err != nil {
		fmt.Println("[ERROR] Failed to download:", err)
		json.NewEncoder(w).Encode(Resp{Err: err.Error()})
		return
	}
	defer resp.Body.Close()
fmt.Println("[INFO] Response status:", resp.Status)
fmt.Println("[INFO] Content-Type:", resp.Header.Get("Content-Type"))
	tmp := filepath.Join(os.TempDir(), fmt.Sprintf("video_%d.mp4", time.Now().UnixNano()))
	out, err := os.Create(tmp)
	if err != nil {
		fmt.Println("[ERROR] Failed to create temp file:", err)
		json.NewEncoder(w).Encode(Resp{Err: err.Error()})
		return
	}
	defer out.Close()

	fmt.Println("[INFO] Saving downloaded file to:", tmp)

	_, err = io.Copy(out, resp.Body)
	if err != nil {
		fmt.Println("[ERROR] Failed to write file:", err)
		json.NewEncoder(w).Encode(Resp{Err: err.Error()})
		return
	}

	fmt.Println("[INFO] Download finished successfully:", tmp)
	json.NewEncoder(w).Encode(Resp{Path: tmp})
} */

func main() {
	fmt.Println("[START] Go downloader starting on port :8081")
	http.HandleFunc("/download", downloadHandler)
	if err := http.ListenAndServe(":8081", nil); err != nil {
		fmt.Println("[FATAL] Failed to start server:", err)
	}
}