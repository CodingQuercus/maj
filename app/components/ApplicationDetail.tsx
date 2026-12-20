'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { JobApplication, Contact, ApplicationEvent } from '@/lib/types';
import { formatDate, todayLocal } from '@/lib/dates';
import { deadlinePassed } from '@/lib/deadline';

import { WORK_TYPE_LABELS } from '@/lib/status';
import { lastApplicationsUrl } from '@/lib/navigation';

import {
    ArrowLeft,
    Pencil,
    FileText,
    StickyNote,
    Users,
    Building2,
    MapPin,
    Briefcase,
    Calendar,
    Plus,
    Trash2,
    ExternalLink,
} from 'lucide-react';

import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    AlertDialog,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import ApplicationDrawer from './ApplicationDrawer';
import EventsSection from './EventsSection';
import { MobileMenuButton } from './MobileMenu';
import SectionLabel from './SectionLabel';
import StatusPopover from './StatusPopover';

type ApplicationDetailProps = {
    application: JobApplication;
    // Loaded on the server together with the application.
    initialContacts: Contact[];
    initialEvents: ApplicationEvent[];
};

export default function ApplicationDetail({
    application,
    initialContacts,
    initialEvents,
}: ApplicationDetailProps) {
    const [deleting, setDeleting] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [contacts, setContacts] = useState<Contact[]>(initialContacts);
    const [savingContact, setSavingContact] = useState(false);
    const [deletingContactId, setDeletingContactId] = useState<string | null>(null);
    const [addingContact, setAddingContact] = useState(false);
    const [contactName, setContactName] = useState('');
    const [contactEmail, setContactEmail] = useState('');
    const [contactRole, setContactRole] = useState('');
    const [deleteError, setDeleteError] = useState<string | null>(null);
    const [contactError, setContactError] = useState<string | null>(null);

    const router = useRouter();
    const supabase = useMemo(() => createClient(), []);

    const isSaved = application.status === 'saved';
    const missed = deadlinePassed(application);
    const [markingApplied, setMarkingApplied] = useState(false);

    // Saved -> Applied, dated today (can be changed in Edit).
    const markAsApplied = async () => {
        setMarkingApplied(true);
        const { error } = await supabase
            .from('job_applications')
            .update({
                status: 'applied',
                applied_at: new Date(todayLocal()).toISOString(),
            })
            .eq('id', application.id);
        setMarkingApplied(false);
        if (error) {
            toast.error('Could not update the application. Please try again.');
            return;
        }
        toast.success('Marked as applied');
        router.refresh();
    };

    const handleDelete = async () => {
        setDeleting(true);
        setDeleteError(null);
        const { error } = await supabase
            .from('job_applications')
            .delete()
            .eq('id', application.id);

        if (error) {
            setDeleteError('Could not delete application. Please try again.');
            setDeleting(false);
            setConfirmDeleteOpen(false);
            return;
        }
        toast.success('Application deleted');
        router.push(lastApplicationsUrl());
        router.refresh();
    };

    const handleAddContact = async () => {
        setContactError(null);
        if (!contactName.trim()) return;
        setSavingContact(true);
        const { data, error } = await supabase
            .from('contacts')
            .insert({
                job_application_id: application.id,
                name: contactName,
                email: contactEmail || null,
                role: contactRole || null,
            })
            .select()
            .single();
        setSavingContact(false);

        if (error) {
            setContactError('Could not add contact. Please try again.')
            return
        }
        toast.success('Contact added');
        setContacts([...contacts, data]);
        setContactName('');
        setContactEmail('');
        setContactRole('');
        setAddingContact(false);
        setContactError(null);
    };

    const handleDeleteContact = async (id: string) => {
        setContactError(null);
        setDeletingContactId(id);
        const { error } = await supabase.from('contacts').delete().eq('id', id);
        setDeletingContactId(null);
        if (error) {
            toast.error('Could not delete contact. Please try again.');
            return
        }
        const removed = contacts.find((c) => c.id === id);
        setContacts(contacts.filter((c) => c.id !== id));
        toast.success('Contact removed', {
            // Longer than the default 4s so there is time to reach the Undo button.
            duration: 8000,
            // Re-creates the contact with its original id and date, so it returns to the same place.
            action: removed && {
                label: 'Undo',
                onClick: () => restoreContact(removed),
            },
        });
    };

    const restoreContact = async (contact: Contact) => {
        const { data, error } = await supabase
            .from('contacts')
            .insert(contact)
            .select()
            .single();
        if (error) {
            toast.error('Could not restore the contact. Please add it again.');
            return;
        }
        setContacts((prev) =>
            [...prev, data].sort((a, b) => a.created_at.localeCompare(b.created_at))
        );
        toast.success('Contact restored');
    };

    // Shared styles for the small meta rows under the title.
    const metaItem = 'flex items-center gap-1 text-sm text-[var(--color-text-secondary)]';
    const metaIcon = 'text-[var(--color-text-tertiary)]';
    const emptyText = 'text-sm text-[var(--color-text-tertiary)]';

    return (
        <>
            {/* One column width for the whole page, so Edit, the section buttons and Delete
                share a right edge and stay near the text on wide screens. */}
            <div className="max-w-[800px] p-4 sm:p-8">
                {/* A real link to the list (works when opened from a shared link too). A plain
                    click returns to the list with the filters the user left it with. */}
                {/* Phones: the menu button gets its own row above Back, so the two aren't
                    mistaken for one control. From sm up the button is hidden. */}
                <div className="mb-2 flex flex-col items-start gap-1 sm:mb-3">
                <MobileMenuButton />
                {/* Pulled left by its padding, so the arrow lines up with the title. */}
                <Button asChild variant="ghost" size="sm" className="-ml-3">
                    <Link
                        href="/applications"
                        onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                            e.preventDefault();
                            router.push(lastApplicationsUrl());
                        }}
                    >
                        <ArrowLeft size={16} aria-hidden="true" />
                        Back to applications
                    </Link>
                </Button>
                </div>

                {/* Header */}
                <header className="mb-3 flex flex-col gap-3 sm:mb-6">
                    <div className="flex items-center justify-between gap-4">
                        <h1 className="min-w-0 text-xl break-words sm:text-3xl">{application.title}</h1>
                        {/* The actions on the whole application, together at the top. */}
                        <div className="flex shrink-0 gap-2">
                            {/* Icons only on phones, so the title keeps its room. */}
                            <Button
                                variant="outline"
                                size="sm"
                                aria-label="Edit application"
                                onClick={() => setDrawerOpen(true)}
                            >
                                <Pencil size={14} aria-hidden="true" />
                                <span className="hidden sm:inline">Edit</span>
                            </Button>
                            <AlertDialog
                                open={confirmDeleteOpen}
                                // Stay open while deleting so the spinner stays visible.
                                onOpenChange={(next) => !deleting && setConfirmDeleteOpen(next)}
                            >
                                <AlertDialogTrigger asChild>
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        aria-label="Delete application"
                                        className="text-destructive hover:text-destructive"
                                    >
                                        <Trash2 size={14} aria-hidden="true" />
                                        <span className="hidden sm:inline">Delete</span>
                                    </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Delete this application?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            {`${application.title} at ${application.company} will be permanently deleted. This can't be undone.`}
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
                                        {/* A plain Button rather than AlertDialogAction, which would close the dialog before the delete finishes. */}
                                        <Button variant="destructive" onClick={handleDelete} loading={deleting}>
                                            {deleting ? 'Deleting…' : 'Delete application'}
                                        </Button>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                        </div>
                    </div>
                    {deleteError && (
                        <p className="field-error" role="alert">
                            {deleteError}
                        </p>
                    )}

                    {/* Status uses the same menu as the list, so it is changed the same way everywhere. */}
                    <div className="flex flex-wrap items-center gap-4">
                        {/* Keyed by status so it picks up a change made elsewhere on the page
                            (e.g. "Set status to Interview" after adding an interview). */}
                        <StatusPopover
                            key={application.status}
                            applicationId={application.id}
                            currentStatus={application.status}
                        />
                        {application.company && (
                            <span className={metaItem}>
                                <Building2 size={14} aria-hidden="true" className={metaIcon} />
                                {application.company}
                            </span>
                        )}
                        {application.location && (
                            <span className={metaItem}>
                                <MapPin size={14} aria-hidden="true" className={metaIcon} />
                                {application.location}
                            </span>
                        )}
                        {application.work_type && (
                            <span className={metaItem}>
                                <Briefcase size={14} aria-hidden="true" className={metaIcon} />
                                {WORK_TYPE_LABELS[application.work_type]}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap gap-2 text-xs text-[var(--color-text-tertiary)] tabular-nums">
                        {application.applied_at && (
                            <span className="flex items-center gap-1">
                                <Calendar size={12} aria-hidden="true" />
                                Applied {formatDate(application.applied_at)}
                            </span>
                        )}
                        {/* The deadline is the last day to apply: only shown while saved. */}
                        {isSaved && application.deadline && (
                            <span className="flex items-center gap-1">
                                <Calendar size={12} aria-hidden="true" />
                                Apply by {formatDate(application.deadline)}
                            </span>
                        )}
                    </div>

                    {/* Saved (not applied yet): one click to record applying. After a missed
                        deadline the user chooses what happens; nothing changes by itself. */}
                    {isSaved && (
                        <div className="flex flex-col gap-3 rounded-lg border border-dashed border-[var(--color-border-hard)] bg-[var(--color-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
                            <p className="text-sm text-[var(--color-text-secondary)]" suppressHydrationWarning>
                                {missed
                                    ? `The last day to apply was ${formatDate(application.deadline!)}. Did you apply?`
                                    : 'Not applied yet.'}
                            </p>
                            <div className="flex shrink-0 gap-2">
                                <Button size="sm" onClick={markAsApplied} loading={markingApplied}>
                                    Mark as applied
                                </Button>
                                {missed && (
                                    <Button variant="destructive" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
                                        Delete
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </header>

                <hr />

                {/* Job description */}
                <section className="py-4">
                    <div className="mb-3 flex items-center justify-between">
                        <SectionLabel icon={<FileText size={16} />} label="Job description" noMargin />
                        {application.url && (
                            <Button asChild variant="ghost" size="sm" className="text-primary hover:text-primary">
                                <Link href={application.url} target="_blank" rel="noopener noreferrer">
                                    <ExternalLink size={16} aria-hidden="true" />
                                    View posting
                                </Link>
                            </Button>
                        )}
                    </div>
                    {application.description ? (
                        <p className="text-sm whitespace-pre-wrap">{application.description}</p>
                    ) : (
                        <p className={emptyText}>No description added.</p>
                    )}
                </section>

                <hr />

                {/* Events (interviews, tests…), after the posting they belong to. */}
                <EventsSection
                    applicationId={application.id}
                    status={application.status}
                    initialEvents={initialEvents}
                />

                <hr />

                {/* Notes */}
                <section className="py-4">
                    <SectionLabel icon={<StickyNote size={16} />} label="Notes" />
                    {application.notes ? (
                        <p className="text-sm whitespace-pre-wrap">{application.notes}</p>
                    ) : (
                        <p className={emptyText}>No notes added.</p>
                    )}
                </section>

                <hr />

                {/* Contacts */}
                <section className="py-4">
                    <div className="mb-3 flex items-center justify-between">
                        <SectionLabel icon={<Users size={16} />} label="Contacts" noMargin />
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setAddingContact(!addingContact)}
                            aria-expanded={addingContact}
                        >
                            <Plus size={14} aria-hidden="true" />
                            Add contact
                        </Button>
                    </div>

                    {addingContact && (
                        <div className="mb-4 flex max-w-[480px] flex-col gap-3 rounded-lg bg-muted p-4">
                            <Input
                                placeholder="Name *"
                                value={contactName}
                                aria-label="Contact name"
                                onChange={(e) => setContactName(e.target.value)}
                            />
                            <Input
                                type="email"
                                // The contact's address, not the user's: keep the browser from autofilling it.
                                autoComplete="off"
                                spellCheck={false}
                                placeholder="Email"
                                aria-label="Contact email"
                                value={contactEmail}
                                onChange={(e) => setContactEmail(e.target.value)}
                            />
                            <Input
                                placeholder="Role (e.g. Recruiter)"
                                aria-label="Contact role"
                                value={contactRole}
                                onChange={(e) => setContactRole(e.target.value)}
                            />
                            {contactError && (
                                <p className="field-error" role="alert">
                                    {contactError}
                                </p>
                            )}
                            <div className="flex gap-2">
                                <Button size="sm" onClick={handleAddContact} loading={savingContact}>
                                    {savingContact ? 'Saving…' : 'Save'}
                                </Button>
                                <Button variant="ghost" size="sm" onClick={() => setAddingContact(false)}>
                                    Cancel
                                </Button>
                            </div>
                        </div>
                    )}

                    {contacts.length === 0 && !addingContact && (
                        <p className={emptyText}>No contacts added.</p>
                    )}

                    <ul className="flex flex-col gap-2">
                        {contacts.map((contact) => (
                            <li
                                key={contact.id}
                                className="flex items-center justify-between gap-3 rounded-lg bg-muted px-4 py-3"
                            >
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">{contact.name}</p>
                                    {contact.role && (
                                        <p className="truncate text-xs text-[var(--color-text-tertiary)]">{contact.role}</p>
                                    )}
                                    {contact.email && (
                                        <p className="truncate text-xs text-[var(--color-text-tertiary)]">{contact.email}</p>
                                    )}
                                </div>
                                <Button
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Delete contact ${contact.name}`}
                                    onClick={() => handleDeleteContact(contact.id)}
                                    loading={deletingContactId === contact.id}
                                >
                                    {deletingContactId !== contact.id && (
                                        <Trash2 size={14} aria-hidden="true" className="text-destructive" />
                                    )}
                                </Button>
                            </li>
                        ))}
                    </ul>
                </section>

            </div>

            <ApplicationDrawer
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                application={application}
            />
        </>
    );
}
