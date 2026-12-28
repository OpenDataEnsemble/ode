package client

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/OpenDataEnsemble/ode/synkronus-cli/pkg/client/generated"
)

func TestAttachmentRequestsSendVersion(t *testing.T) {
	const version = "1.2.3"
	const contents = "synthetic attachment"
	input := filepath.Join(t.TempDir(), "fixture.txt")
	if err := os.WriteFile(input, []byte(contents), 0600); err != nil {
		t.Fatal(err)
	}
	for _, method := range []string{http.MethodPut, http.MethodGet, http.MethodHead} {
		t.Run(method, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.Method != method || r.URL.Path != "/api/attachments/fixture.txt" {
					t.Errorf("unexpected request: %s %s", r.Method, r.URL.Path)
					w.WriteHeader(http.StatusBadRequest)
					return
				}
				if got := r.Header.Get("x-ode-version"); got != version {
					t.Errorf("x-ode-version = %q; want %q", got, version)
					w.WriteHeader(http.StatusUpgradeRequired)
					return
				}
				switch method {
				case http.MethodPut:
					w.Header().Set("Content-Type", "application/json")
					_, _ = w.Write([]byte(`{"status":"success"}`))
				case http.MethodGet:
					_, _ = w.Write([]byte(contents))
				}
			}))
			defer server.Close()

			api, err := generated.NewClientWithResponses(server.URL)
			if err != nil {
				t.Fatal(err)
			}
			c := &Client{BaseURL: server.URL, APIVersion: version, api: api}
			switch method {
			case http.MethodPut:
				if _, err := c.UploadAttachment("fixture.txt", input); err != nil {
					t.Fatal(err)
				}
			case http.MethodGet:
				output := filepath.Join(t.TempDir(), "download.txt")
				if err := c.DownloadAttachment("fixture.txt", output); err != nil {
					t.Fatal(err)
				}
				got, err := os.ReadFile(output)
				if err != nil || string(got) != contents {
					t.Fatalf("download = %q, %v; want %q", got, err, contents)
				}
			case http.MethodHead:
				exists, err := c.AttachmentExists("fixture.txt")
				if err != nil || !exists {
					t.Fatalf("exists = %t, %v; want true, nil", exists, err)
				}
			}
		})
	}
}
