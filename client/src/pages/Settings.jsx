import { t } from '../i18n/index.js';
import Sidebar from '../components/Sidebar.jsx';
import General from './settings/General.jsx';
import Colors from './settings/Colors.jsx';
import Customize from './settings/Customize.jsx';
import SignIn from './settings/SignIn.jsx';
import Email from './settings/Email.jsx';
import Lookups from './settings/Lookups.jsx';
import Users from './settings/Users.jsx';
import Projects from './settings/Projects.jsx';
import Roles from './settings/Roles.jsx';
import Snapshots from './settings/Snapshots.jsx';
import Monitoring from './Monitoring.jsx';

// [group, [[section id, icon, component]]]. The section is part of the address (#settings/roles), so it can be bookmarked.
const GROUPS = [
  ['workspace', [['general', 'sliders', General], ['customize', 'palette', Customize], ['colors', 'tag', Colors]]],
  ['access', [['signin', 'shield', SignIn], ['users', 'users', Users], ['roles', 'key', Roles]]],
  ['testing', [['projects', 'folder', Projects], ['lookups', 'server', Lookups], ['email', 'mail', Email]]],
  ['system', [['snapshots', 'camera', Snapshots], ['monitoring', 'activity', Monitoring]]],
];
const ALL = GROUPS.flatMap(([, items]) => items);

export default function Settings({ reloadConfig, section }) {
  const current = ALL.find(([id]) => id === section) || ALL[0];
  const Body = current[2];
  return (
    <div className="grid gap-6 md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="md:sticky md:top-20 md:self-start">
        <Sidebar variant="panel" label={t('nav.settings')} current={current[0]}
          sections={GROUPS.map(([g, items]) => ({ title: t(`set.group.${g}`), items: items.map(([id, icon]) => ({ id, icon, label: t(`set.section.${id}`), href: `#settings/${id}` })) }))} />
      </aside>
      <div className="min-w-0"><Body key={current[0]} reloadConfig={reloadConfig} /></div>
    </div>
  );
}
