import { notFound } from "next/navigation";
import ScenarioGame from "@/components/scenario-game";
import { readAppConfig } from "@/lib/admin-config";

export const dynamic = "force-dynamic";

export default async function ScenarioPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const config = await readAppConfig();
  const scenario = config.scenarios.find((item) => item.id === slug && item.enabled !== false);
  if (!scenario) notFound();
  return (
    <ScenarioGame
      scenario={scenario}
      scenarios={config.scenarios}
      roleImages={config.roleImages}
      hiddenRoleBackgroundImage={config.hiddenRoleBackgroundImage}
      siteBannerImage={config.siteBannerImage}
      scenarioImage={config.scenarioImages[scenario.id]}
      experience={config.experience}
    />
  );
}