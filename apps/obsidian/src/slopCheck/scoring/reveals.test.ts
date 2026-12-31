import { revealsOf } from "@/slopCheck/scoring/reveals";
import type { Lang } from "@/slopCheck/ui/patterns";

const marksIn = (text: string, lang: Lang) =>
  revealsOf(text, lang).map(({ from, to }) => text.slice(from, to));

describe("reveals", () => {
  describe("revealsOf()", () => {
    it.each<[Lang, string, string]>([
      ["zh", "我跑了三年。那一刻突然明白：我是在打理软件。", "那一刻突然明白："],
      ["zh", "這是一種對生命的慈悲——承認遺憾，卻依然選擇深情。", "這是一種對生命的慈悲——"],
      [
        "en",
        "I ran every day. That was the secret: running slower than my pride wanted.",
        "That was the secret:",
      ],
      [
        "en",
        "The frog’s skin is more than just a barrier—it’s an entire ecosystem.",
        "The frog’s skin is more than just a barrier—",
      ],
    ])("finds the colon or dash that holds back the point (%s: %s)", (lang, text, lead) => {
      expect(marksIn(text, lang)).toEqual([lead]);
    });

    it.each<[Lang, string]>([
      ["zh", "手抓饭:味道有点甜，吃多了腻。"],
      ["zh", "他笑着说：“记不得了。”"],
      ["zh", "我们需要带的东西：\n水\n帽子"],
      ["en", "Address: 14 Mill Road, Leeds."],
      ["en", 'She told me: "Go home."'],
      ["en", "The bus — a red one — was late again."],
      ["en", "We met at 10:30 near https://example.com today."],
      ["en", "You have a couple of options:\nWalk.\nTake the bus."],
    ])("leaves labels, quotes, lists, asides, times and links alone (%s: %s)", (lang, text) => {
      expect(marksIn(text, lang)).toEqual([]);
    });

    it("tells a point that ends its paragraph from one in the middle", () => {
      const text = "我跑了三年。那一刻突然明白：我是在打理软件。";
      expect(revealsOf(text, "zh").map(({ lands }) => lands)).toEqual([true]);
      expect(revealsOf(`${text}后来就不跑了。`, "zh").map(({ lands }) => lands)).toEqual([false]);
    });

    it("notes where the build-up starts when a short sentence leads into it", () => {
      const text = "还有一种，全靠手写。隔壁店主只留下一张纸条：一本手写的账，记了九年。";
      expect(revealsOf(text, "zh")[0].buildup).toBe(0);
    });
  });
});
