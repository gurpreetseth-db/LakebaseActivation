import { useState } from 'react';
import { Button } from '@databricks/appkit-ui/react';
import { Check, Copy } from 'lucide-react';

/** A code block with a copy button. Falls back silently where the clipboard API is unavailable. */
export function CodeSnippet({ label, language, code }: { label?: string; language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard
      ?.writeText(code)
      .then(() => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => undefined);
  };

  return (
    <div className="overflow-hidden rounded-md border bg-muted/40">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/60 px-3 py-1.5">
        <span className="truncate text-xs font-medium text-foreground">
          {label ?? 'Snippet'} <span className="font-normal text-muted-foreground">· {language}</span>
        </span>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs"
          onClick={copy}
          aria-label={`Copy ${label ?? 'snippet'}`}
        >
          {copied ? (
            <Check className="mr-1 h-3.5 w-3.5" aria-hidden />
          ) : (
            <Copy className="mr-1 h-3.5 w-3.5" aria-hidden />
          )}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}
