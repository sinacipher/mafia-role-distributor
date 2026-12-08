import { notFound } from "next/navigation";
import ScenarioGame from "@/components/scenario-game";
import { getScenario } from "@/lib/scenarios";

export default async function ScenarioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const scenario = getScenario(slug);
  if (!scenario || scenario.id === "target") notFound();
  return <ScenarioGame scenario={scenario} />;
}
