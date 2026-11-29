import { extractYoutubeVideoId, getDomainFromUrl } from "@copilot/core/url";

describe("url", () => {
  describe("getDomainFromUrl()", () => {
    it("returns the host name of a URL without its leading www", () => {
      expect(getDomainFromUrl("https://www.example.com/docs/page?q=1#top")).toBe("example.com");
    });

    it("keeps subdomains other than www and drops the port", () => {
      expect(getDomainFromUrl("http://docs.example.org:8080/a")).toBe("docs.example.org");
    });

    it("returns the input unchanged when it is not a valid URL", () => {
      expect(getDomainFromUrl("not a url")).toBe("not a url");
    });
  });

  describe("extractYoutubeVideoId()", () => {
    it.each([
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.youtube.com/embed/dQw4w9WgXcQ",
      "https://www.youtube.com/v/dQw4w9WgXcQ",
      "https://www.youtube.com/shorts/dQw4w9WgXcQ",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
    ])("returns the 11-character video id from %s", (url) => {
      expect(extractYoutubeVideoId(url)).toBe("dQw4w9WgXcQ");
    });

    it("returns null for a URL that is not a YouTube video", () => {
      expect(extractYoutubeVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toBeNull();
    });

    it("returns null when the video id is shorter than 11 characters", () => {
      expect(extractYoutubeVideoId("https://youtu.be/short")).toBeNull();
    });
  });
});
