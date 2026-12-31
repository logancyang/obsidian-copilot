import type { JevClient } from "@/slopCheck/jev";
import type { FoundPattern } from "@/slopCheck/scoring/scoreNote";

type Broca = JevClient["broca"];
type Choice = Awaited<ReturnType<Broca>>[string];

const NO_CHANCE: Choice["probabilities"] = {
  plain: 0,
  contrast: 0,
  turn: 0,
  line: 0,
  weighty: 0,
  candour: 0,
  setup: 0,
  comfort: 0,
  threes: 0,
  image: 0,
  depth: 0,
  ending: 0,
  transition: 0,
  tail: 0,
};

export function choiceOf(chances: Partial<Choice["probabilities"]>): Choice {
  return { probabilities: { ...NO_CHANCE, ...chances } };
}

export function fakeJev(found: Readonly<Record<string, FoundPattern>>) {
  const answer: Broca = async ({ lines }, questions) =>
    Object.fromEntries(
      Object.keys(questions).map((id) => {
        const pattern = found[lines[id]];
        return [id, choiceOf(pattern ? { plain: 0, [pattern]: 1 } : { plain: 1 })];
      })
    );
  const broca = jest.fn<ReturnType<Broca>, Parameters<Broca>>(answer);
  const asked = () =>
    broca.mock.calls.map(([{ lines }, questions]) => Object.keys(questions).map((id) => lines[id]));
  return { answer, asked, broca };
}
