/** Beside a message that only a reload puts right: opened from a phone's home screen the site has no browser button for it. The page comes back as it stood (useKyotoEngine keeps it in the history entry). */
export function ReloadButton({ t }: { t: (key: string) => string }) {
  return <button type="button" className="ui-button" onClick={() => window.location.reload()}>{t('reload')}</button>;
}
