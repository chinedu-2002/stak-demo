from pathlib import Path
p = Path('src/routes/_app.home.tsx')
s = p.read_text(encoding='utf-8')
header = '''import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { HomeContent } from "@/app/home/HomeContent";
import { HomeSkeleton } from "@/app/home/HomeSkeleton";
import { PageHeader } from "@/app/PageHeader";
import { useAccountDisplay } from "@/app/useAccountDisplay";
import { NotificationsPanel } from "@/app/notifications/NotificationsPanel";
import { useProfileStats } from "@/app/profile/stats";

'''
s = header + s[s.index('type NotificationsVariant'):]
s = s[:s.index('\t// below 1024 the panel\'s seat:')]
s += '''\tconst greeting = useAccountDisplay().greeting;
\treturn (
\t\t<div className="native-content native-home relative">
\t\t\t<PageHeader title={greeting} onBell={onBell} />
\t\t\t{panel && <NotificationsPanel variant={panel} seat="flow" onClose={() => setPanel(null)} />}
\t\t\t<HomeContent techShare={stats.techShare} remaining={stats.remaining} decided={stats.deck.decided.size} firstRun={isFirstRun} />
\t\t</div>
\t);
}
'''
s = s.replace('const PANEL_CLEAR_OF = \'h1, [data-node-id="2:449"], [data-node-id="2:450"]\';\n', '')
p.write_text(s, encoding='utf-8')
