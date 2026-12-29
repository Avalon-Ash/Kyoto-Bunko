import React from 'react';
import { ReloadButton } from './ReloadButton';

type Props = { t: (key: string) => string; children: React.ReactNode };

/** A part whose code comes when it is opened. A page left open over a new version asks for files that are gone, and only a reload brings the new ones: without this the whole page would go empty. */
export class LatePart extends React.Component<Props, { lost: boolean }> {
  state = { lost: false };
  static getDerivedStateFromError() { return { lost: true }; }
  render() {
    const { t, children } = this.props;
    if (this.state.lost) return <div className="ui-status" role="alert"><p>{t('part_failed')}</p><ReloadButton t={t} /></div>;
    return <React.Suspense fallback={<div className="ui-status" role="status">{t('loading')}</div>}>{children}</React.Suspense>;
  }
}
