// Render-only stand-ins for the enterprise shell in the Sprint 13–16 UI harnesses.
// The real shell owns layout, brand and display controls (browser-verified separately);
// these stubs keep the dashboard markup under test identical to what the shell slots render.
import * as status from '../../src/lib/enterprise-ui/status.ts';

export function enterpriseModules(React, language) {
  const t = (en, bn) => (language() === 'bn' ? bn : en);
  const Shell = ({title, navigation, context, notice, children, onRefresh, onSignOut, refreshing, signingOut, links = []}) =>
    React.createElement('div', {'data-enterprise-ui': ''},
      React.createElement('header', null, React.createElement('h1', null, title),
        onRefresh && React.createElement('button', {type: 'button', onClick: onRefresh, disabled: refreshing || undefined}, t('Refresh', 'রিফ্রেশ')),
        onSignOut && React.createElement('button', {type: 'button', onClick: onSignOut, disabled: signingOut || undefined}, t('Sign out', 'সাইন আউট'))),
      React.createElement('aside', null, navigation,
        links.length ? React.createElement('nav', null, links.map(link => React.createElement('a', {key: link.href, href: link.href}, link.label))) : null),
      context ? React.createElement('div', null, context) : null,
      notice ? React.createElement('div', null, notice) : null,
      React.createElement('main', null, children));
  return [['@/components/enterprise-ui/EnterpriseShell', {default: Shell}], ['@/lib/enterprise-ui/status', status]];
}
