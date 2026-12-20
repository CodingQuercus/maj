'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, Clock, MapPin } from 'lucide-react';

import { JobApplication } from '@/lib/types';
import { formatDate } from '@/lib/dates';
import StatusPopover from './StatusPopover';
import { deadlinePassed, upcomingDeadline } from '@/lib/deadline';
import { cn } from '@/lib/utils';

// A saved job's deadline: "Apply within 3 days" when it is in the next two weeks (urgent
// when three days or less remain), "Deadline passed", or null when there is nothing to say.
function deadlineNote(application: JobApplication) {
    if (deadlinePassed(application))
        return { label: 'Deadline passed', urgent: false };
    return upcomingDeadline(application);
}

// The note above, amber when urgent.
function DeadlineNote({
    application,
    className,
}: ApplicationItemProps & { className?: string }) {
    const info = deadlineNote(application);
    if (!info) return null;
    return (
        <span
            className={cn(
                'flex items-center gap-1 text-xs font-normal',
                info.urgent
                    ? 'text-[var(--status-interview-text)]'
                    : 'text-[var(--color-text-tertiary)]',
                className
            )}
            // "Today" can differ between the server and the browser around midnight.
            suppressHydrationWarning
        >
            <Clock size={12} aria-hidden="true" />
            {info.label}
        </span>
    );
}

type ApplicationItemProps = {
    application: JobApplication;
};

// The title is a real link whose ::after covers the whole row/card, so the entire row is
// clickable while keeping link behaviour (Cmd/Ctrl-click, middle-click, "open in new tab").
// The status menu sits above that overlay (relative z-10) so it stays clickable.
const stretchedLink =
    "text-foreground no-underline outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:shadow-[inset_0_0_0_2px_var(--color-focus)]";

const appliedAt = (application: JobApplication) =>
    application.applied_at ? formatDate(application.applied_at) : '—';

// Card in the phone list.
export function ApplicationCard({ application }: ApplicationItemProps) {
    const href = `/applications/${application.id}`;
    return (
        <li
            className={cn(
                'relative flex flex-col gap-2 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow,opacity] hover:border-[var(--color-border-hard)] hover:shadow-[var(--shadow-sm)]',
                // Missed deadline: muted until the user decides what to do with it.
                deadlinePassed(application) && 'opacity-60 hover:opacity-100'
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <Link
                        href={href}
                        className={`block text-sm font-semibold after:rounded-xl ${stretchedLink}`}
                    >
                        {application.title}
                    </Link>
                    <p className="mt-0.5 truncate text-sm text-[var(--color-text-secondary)]">
                        {application.company}
                    </p>
                </div>
                {/* Pulled up so the badge's middle lines up with the title. */}
                <div className="relative z-10 -mt-1 shrink-0">
                    <StatusPopover
                        applicationId={application.id}
                        currentStatus={application.status}
                    />
                </div>
            </div>
            {/* Place, date and deadline on one row at the bottom, so every card has the same
                layout. Same icons as on the application's page. */}
            {(application.location ||
                application.applied_at ||
                deadlineNote(application)) && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-text-tertiary)] tabular-nums">
                    {application.location && (
                        <span className="flex min-w-0 items-center gap-1">
                            <MapPin
                                size={12}
                                aria-hidden="true"
                                className="shrink-0"
                            />
                            <span className="truncate">
                                {application.location}
                            </span>
                        </span>
                    )}
                    {application.applied_at && (
                        <span className="flex items-center gap-1">
                            <Calendar size={12} aria-hidden="true" />
                            <span className="sr-only">Applied </span>
                            {appliedAt(application)}
                        </span>
                    )}
                    <DeadlineNote application={application} />
                </div>
            )}
        </li>
    );
}

// Row in the table (sm and up). Location only shows from lg, like its column header.
export function ApplicationRow({ application }: ApplicationItemProps) {
    const router = useRouter();
    const href = `/applications/${application.id}`;

    // The pinned Role cell is position: sticky, which would trap a stretched link's overlay
    // inside that cell. So the row handles plain clicks itself, while the title stays a real
    // link for keyboard users and Cmd/Ctrl/middle-click.
    const openOnClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
        if ((e.target as HTMLElement).closest('a, button')) return;
        if (window.getSelection()?.toString()) return; // selecting text, not opening
        router.push(href);
    };

    return (
        <tr
            onClick={openOnClick}
            // Borders on the cells: the table uses border-separate (for the sticky header).
            className={cn(
                'group cursor-pointer transition-[background-color,opacity] hover:bg-[var(--color-surface)] [&>td]:border-b [&>td]:border-[var(--color-border-soft)]',
                // Missed deadline: muted until the user decides what to do with it.
                deadlinePassed(application) && 'opacity-60 hover:opacity-100'
            )}
        >
            <td
                className="sticky left-0 z-10 truncate bg-background px-4 py-3 text-sm font-medium shadow-[inset_-1px_0_0_var(--color-border-soft)] transition-colors group-hover:bg-[var(--color-surface)]"
                title={application.title}
            >
                <Link
                    href={href}
                    className="rounded-sm text-foreground no-underline outline-none hover:underline focus-ring"
                >
                    {application.title}
                </Link>
                <DeadlineNote application={application} className="mt-0.5" />
            </td>
            <td
                className="truncate px-4 py-3 text-sm text-[var(--color-text-secondary)]"
                title={application.company}
            >
                {application.company}
            </td>
            <td className="truncate px-4 py-3 text-sm text-[var(--color-text-tertiary)]">
                {application.location ?? '—'}
            </td>
            <td className="px-4 py-3 text-sm whitespace-nowrap text-[var(--color-text-tertiary)] tabular-nums">
                {appliedAt(application)}
            </td>
            <td className="px-4 py-3">
                <StatusPopover
                    applicationId={application.id}
                    currentStatus={application.status}
                />
            </td>
        </tr>
    );
}
