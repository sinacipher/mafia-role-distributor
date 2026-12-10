import MafiaApp from "@/components/mafia-app";
import { readAppConfig } from "@/lib/admin-config";

export const dynamic = "force-dynamic";

export default async function Home() {
  const config = await readAppConfig();
  return (
    <MafiaApp
      initialSiteBannerImage={config.siteBannerImage ?? null}
      initialScenarios={config.scenarios}
      initialScenarioImages={config.scenarioImages}
      initialRoleImages={config.roleImages}
      initialHiddenRoleBackgroundImage={config.hiddenRoleBackgroundImage ?? null}
    />
  );
}
