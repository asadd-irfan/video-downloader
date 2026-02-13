package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"time"
	"strings"
	"syscall"
	"math/rand"
	"os/exec" // Import for executing external commands
    
)
 const YT_DLP_PATH = "resources/bin/yt-dlp.exe"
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
func isTikTok(url string) bool {
    return strings.Contains(url, "tiktok.com") 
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
    tmpName := fmt.Sprintf("video_dl_%d_%d", time.Now().UnixNano(), rand.Intn(1000000000),)
   // tmpDir := os.TempDir()
    
    // yt-dlp will automatically add the correct extension
    outputPath := filepath.Join(downloadDir, tmpName)
	var cmd *exec.Cmd

	if isTikTok(url) {
		cmd = exec.Command("yt-dlp",
		// cmd = exec.Command(YT_DLP_PATH,
		"--cookies", "cookies.txt",
			"--user-agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
			"--referer", "https://www.tiktok.com/",
			"--sleep-requests", "1",
			"--sleep-interval", "3",
			"-P", downloadDir,
			"-o", tmpName + ".%(ext)s",
			"--force-overwrites",
			url,
		)
	} else {
		cmd = exec.Command("yt-dlp",
		// cmd = exec.Command(YT_DLP_PATH,
			"--cookies", "cookies.txt",
			"--sleep-requests", "1",
			"--sleep-interval", "3",
			"-P", downloadDir,
			"-o", tmpName + ".%(ext)s",
			"--force-overwrites",
			url,
		)
	}

	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}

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


func main() {
	fmt.Println("[START] Go downloader starting on port :8081")
	 rand.Seed(time.Now().UnixNano())
	http.HandleFunc("/download", downloadHandler)
	if err := http.ListenAndServe(":8081", nil); err != nil {
		fmt.Println("[FATAL] Failed to start server:", err)
	}
}