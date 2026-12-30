import Game from "@/components/Game";

// the HTML shell carries the chunk hashes, so it must never be served from a cache:
// a cached shell is a browser running last week's game against this week's server
export const dynamic = "force-dynamic";

export default function Page() {
  return <Game />;
}
