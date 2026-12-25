"use client";
import { Link, T, useT } from "@/lib/i18n";
import { Text } from "@/components/page";
export default function View() {
  const t = useT();
  return (
  <Text title={t("How to clip a podcast")}>
    <p>{t("You recorded for an hour. People will watch forty seconds. This is how to find the right forty, by hand or with a tool.")}</p>
    <h2>{t("Find the sentence that sounds wrong on its own")}</h2>
    <p>{t("Read the transcript instead of watching the video. Reading is several times faster, and good clips show up as text. Look for a line that would make a stranger ask “wait, what?”, such as “I got fired for being too early”. Mark these when you see them:")}</p>
    <ul><li>{t("someone admits a mistake,")}</li><li>{t("someone gives a real number,")}</li><li>{t("someone disagrees with what everybody says,")}</li><li>{t("a question gets a short, clear answer.")}</li></ul>
    <p>{t("Skip the first ten minutes on your first pass. Most guests are still warming up.")}</p>
    <h2>{t("Open it one of three ways")}</h2>
    <ol><li><T k="<b>Start in the middle.</b> Cut the greeting, the setup and the “so”. The first word should already be part of the story." /></li><li><T k="<b>Say the strange bit first.</b> Move the surprising line to the front, then let the explanation follow." /></li><li><T k="<b>Ask a question and answer it last.</b> People stay for an answer they’re waiting for." /></li></ol>
    <p>{t("If you can’t choose, make two versions of the same clip and post them a few days apart.")}</p>
    <h2>{t("End right after the payoff")}</h2>
    <p>{t("When the point has landed, stop. No outro, no “anyway”, no logo. A clip that ends a second early gets watched again.")}</p>
    <h2>{t("Check that it makes sense alone")}</h2>
    <p>{t("Play it to someone who hasn’t heard the episode. If they ask who “he” is or what “that” was, add one line of title text or start a sentence earlier.")}</p>
    <h2>{t("Frame it for a phone")}</h2>
    <p>{t("Use a 9:16 picture at 1080 by 1920. Keep the face in the upper half. With two people talking, put one above the other, so both reactions stay visible. Keep words away from the bottom fifth, where the apps show the caption and buttons.")}</p>
    <h2>{t("Caption every word")}</h2>
    <p>{t("Plenty of people watch with the sound off. Use short lines of a few big words, and fix the names, because a tool will get those wrong.")}</p>
    <h2>{t("Post it, then learn from it")}</h2>
    <p>{t("After a few days, look at how many people were still there at three seconds. If most had left, the opening is the problem, not the topic. Change only the first line and try again.")}</p>
    <h2>{t("Or let Loudcut do the first pass")}</h2>
    <p>{t("Loudcut reads your episode inside your browser, lists the strongest moments with the reason for each, frames them and captions every word. You choose, trim and export. The free plan has 5 exports a month.")}</p>
    <p><Link href="/studio" className="btn btn-main !text-milk !no-underline">{t("Clip an episode")}</Link></p>
  </Text>
);
}
