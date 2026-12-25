import type { Change } from '@akshar/capture/schema';

/** The groups that a reader thinks in. Accepted findings are not new, whatever the last run had. */
export function groupChanges(changes: readonly Change[]) {
  const isAccepted = ({ accepted, expired }: Change) => accepted !== undefined && !expired;
  const open = changes.filter((change) => !isAccepted(change));
  const having = (...statuses: Change['status'][]) =>
    open.filter((change) => statuses.includes(change.status) && !change.expired);
  return {
    fresh: having('new'),
    worse: having('worse'),
    expired: open.filter((change) => change.expired),
    same: having('same'),
    fixed: having('fixed'),
    accepted: changes.filter(isAccepted),
    unchecked: having('unchecked'),
  };
}
