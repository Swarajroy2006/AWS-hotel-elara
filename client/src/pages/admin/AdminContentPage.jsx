import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlusIcon } from '@phosphor-icons/react';
import {
  archiveAdminContentItem,
  createAdminContentItem,
  deleteAdminContentAsset,
  getAdminContent,
  getAdminContentItem,
  publishAdminContentItem,
  reorderAdminContentItems,
  restoreAdminContentItem,
  unpublishAdminContentItem,
  updateAdminContentItem,
  uploadAdminContentAsset,
} from '../../services/api/adminService.js';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import ModalDialog from '../../components/common/ModalDialog.jsx';
import ContentTypeTabs from '../../components/admin/content/ContentTypeTabs.jsx';
import ContentStatusFilter from '../../components/admin/content/ContentStatusFilter.jsx';
import ContentTable from '../../components/admin/content/ContentTable.jsx';
import ContentForm from '../../components/admin/content/ContentForm.jsx';
import SortOrderEditor from '../../components/admin/content/SortOrderEditor.jsx';
import OptimisticConflictDialog from '../../components/admin/content/OptimisticConflictDialog.jsx';
import AdminContentErrorState from '../../components/admin/content/AdminContentErrorState.jsx';

const TAB_TO_TYPE = {
  facilities: 'FACILITY',
  dining: 'DINING_OVERVIEW',
  gallery: 'GALLERY',
  testimonials: 'TESTIMONIAL',
  settings: 'SETTINGS',
};

function extractApiError(error, fallback) {
  return error?.response?.data?.error?.message || error?.message || fallback;
}

export function AdminContentPage({ section = 'facilities' }) {
  const primaryType = TAB_TO_TYPE[section] || 'FACILITY';
  const [statusFilter, setStatusFilter] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState('All');
  const [items, setItems] = useState([]);
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editorMode, setEditorMode] = useState(null); // null | { contentType, item }
  const [saving, setSaving] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [formError, setFormError] = useState('');
  const [conflictState, setConflictState] = useState({ open: false, message: '', target: null });
  const [notice, setNotice] = useState('');

  const loadContent = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const primaryRes = await getAdminContent({
        type: primaryType,
        ...(statusFilter ? { status: statusFilter } : {}),
        limit: 100,
      });
      setItems(primaryRes.items || []);

      if (section === 'dining') {
        const menuRes = await getAdminContent({
          type: 'DINING_ITEM',
          ...(statusFilter ? { status: statusFilter } : {}),
          limit: 100,
        });
        setMenuItems(menuRes.items || []);
      } else {
        setMenuItems([]);
      }
    } catch (requestError) {
      setError(extractApiError(requestError, 'Editorial content could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [primaryType, section, statusFilter]);

  useEffect(() => {
    setEditorMode(null);
    setFormError('');
    setNotice('');
    loadContent();
  }, [loadContent]);

  const handleConflict = (requestError, target) => {
    if (requestError?.response?.status === 409) {
      setConflictState({
        open: true,
        message: extractApiError(requestError, 'Content changed elsewhere. Reload the latest version.'),
        target,
      });
      return true;
    }
    return false;
  };

  const handleSave = async (payload) => {
    if (!editorMode) return;
    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      let saved;
      if (editorMode.item) {
        saved = await updateAdminContentItem(editorMode.contentType, editorMode.item.id, payload);
        setNotice('Saved changes.');
      } else {
        saved = await createAdminContentItem(editorMode.contentType, payload);
        setNotice('Draft created.');
      }
      setEditorMode({ contentType: editorMode.contentType, item: saved });
      await loadContent();
    } catch (requestError) {
      if (!handleConflict(requestError, editorMode)) {
        setFormError(extractApiError(requestError, 'Could not save editorial content.'));
      }
    } finally {
      setSaving(false);
    }
  };

  const runTransition = async (contentType, item, fn, successLabel) => {
    setActionBusyId(item.id);
    setFormError('');
    setError('');
    setNotice('');
    try {
      const updated = await fn(contentType, item.id, { expectedVersion: item.version });
      setNotice(successLabel);
      if (editorMode?.item?.id === item.id) {
        setEditorMode({ contentType, item: updated });
      }
      await loadContent();
    } catch (requestError) {
      if (!handleConflict(requestError, { contentType, item })) {
        const message = extractApiError(requestError, 'Status update failed.');
        if (editorMode?.item?.id === item.id) {
          setFormError(message);
        } else {
          setError(message);
        }
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReorder = async (contentType, reorderedPayload) => {
    setActionBusyId('reorder');
    setError('');
    try {
      await reorderAdminContentItems(contentType, reorderedPayload);
      setNotice('Display order updated.');
      await loadContent();
    } catch (requestError) {
      if (!handleConflict(requestError, null)) {
        setError(extractApiError(requestError, 'Could not reorder items.'));
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUploadAsset = async (contentType, item, file, options) => {
    setActionBusyId(item.id);
    setFormError('');
    try {
      const result = await uploadAdminContentAsset(contentType, item.id, file, options);
      setEditorMode({ contentType, item: result.item });
      setNotice('Image uploaded.');
      await loadContent();
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteAsset = async (contentType, item, assetId) => {
    setActionBusyId(item.id);
    setFormError('');
    try {
      const result = await deleteAdminContentAsset(contentType, item.id, assetId);
      setEditorMode({ contentType, item: result.item });
      setNotice('Image removed.');
      await loadContent();
    } catch (requestError) {
      setFormError(extractApiError(requestError, 'Could not remove image.'));
    } finally {
      setActionBusyId(null);
    }
  };

  const menuCategories = useMemo(() => {
    const cats = new Set(menuItems.map((item) => item.category).filter(Boolean));
    return ['All', ...cats];
  }, [menuItems]);

  const visibleMenuItems = useMemo(() => {
    if (menuCategoryFilter === 'All') return menuItems;
    return menuItems.filter((item) => item.category === menuCategoryFilter);
  }, [menuCategoryFilter, menuItems]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-ui text-sm font-medium text-elara-gold">
            Editorial Content Management
          </p>
          <h2 className="mt-1 font-display text-3xl text-elara-dark">
            Hotel Content & Publishing
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ContentStatusFilter value={statusFilter} onChange={setStatusFilter} />
          {section !== 'settings' && (
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setEditorMode({ contentType: primaryType, item: null });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-elara-forest px-4 py-2 font-ui text-xs font-medium text-elara-ivory transition-colors hover:bg-elara-dark"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              New {section === 'dining' ? 'Venue' : 'Draft'}
            </button>
          )}
        </div>
      </div>

      <ContentTypeTabs activeTab={section} />

      {notice && (
        <p role="status" className="rounded-sm border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900">
          {notice}
        </p>
      )}

      <AdminContentErrorState message={error} onRetry={loadContent} />

      <ModalDialog
        open={Boolean(editorMode)}
        onClose={() => {
          if (saving || actionBusyId) return;
          setEditorMode(null);
          setFormError('');
        }}
        canClose={!saving && !actionBusyId && !conflictState.open}
        closeOnBackdrop={!saving && !actionBusyId && !conflictState.open}
        labelledBy="content-editor-modal-title"
        className="max-w-4xl rounded-2xl border elara-hairline bg-white p-0 shadow-2xl"
      >
        {editorMode && (
          <ContentForm
            contentType={editorMode.contentType}
            item={editorMode.item}
            saving={saving}
            actionBusy={Boolean(actionBusyId)}
            serverError={formError}
            onSave={handleSave}
            onCancel={() => {
              setEditorMode(null);
              setFormError('');
            }}
            onPublish={(item) =>
              runTransition(editorMode.contentType, item, publishAdminContentItem, 'Content published.')
            }
            onUnpublish={(item) =>
              runTransition(editorMode.contentType, item, unpublishAdminContentItem, 'Content unpublished to draft.')
            }
            onArchive={(item) =>
              runTransition(editorMode.contentType, item, archiveAdminContentItem, 'Content archived.')
            }
            onRestore={(item) =>
              runTransition(editorMode.contentType, item, restoreAdminContentItem, 'Content restored to draft.')
            }
            onUploadAsset={(item, file, opts) => handleUploadAsset(editorMode.contentType, item, file, opts)}
            onDeleteAsset={(item, assetId) => handleDeleteAsset(editorMode.contentType, item, assetId)}
          />
        )}
      </ModalDialog>

      {loading ? (
        <LoadingSkeleton rows={4} label="Loading editorial content…" />
      ) : (
        <>
          <ContentTable
            items={items}
            busyId={actionBusyId}
            onEdit={(item) => {
              setFormError('');
              setEditorMode({ contentType: primaryType, item });
            }}
            onPublish={(item) =>
              runTransition(primaryType, item, publishAdminContentItem, 'Content published.')
            }
            onUnpublish={(item) =>
              runTransition(primaryType, item, unpublishAdminContentItem, 'Content unpublished to draft.')
            }
            onArchive={(item) =>
              runTransition(primaryType, item, archiveAdminContentItem, 'Content archived.')
            }
            onRestore={(item) =>
              runTransition(primaryType, item, restoreAdminContentItem, 'Content restored to draft.')
            }
          />

          {section !== 'settings' && (
            <SortOrderEditor
              items={items}
              busy={actionBusyId === 'reorder'}
              onReorder={(payload) => handleReorder(primaryType, payload)}
            />
          )}

          {section === 'dining' && (
            <section className="space-y-4 border-t elara-hairline pt-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-2xl text-elara-dark">Menu Items</h3>
                  <p className="text-xs text-elara-muted">
                    Manage individual dishes, INR pricing, dietary labels, and display order.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter menu items by category">
                    {menuCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMenuCategoryFilter(cat)}
                        className={`rounded-lg border px-3 py-1.5 font-ui text-xs font-medium transition-colors ${
                          menuCategoryFilter === cat
                            ? 'border-elara-forest bg-elara-forest text-elara-ivory'
                            : 'border-elara-forest/20 bg-white text-elara-charcoal hover:bg-elara-ivory'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError('');
                      setEditorMode({ contentType: 'DINING_ITEM', item: null });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-elara-forest px-3.5 py-2 font-ui text-xs font-medium text-elara-ivory transition-colors hover:bg-elara-dark"
                  >
                    <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Menu Item
                  </button>
                </div>
              </div>

              <ContentTable
                items={visibleMenuItems}
                busyId={actionBusyId}
                onEdit={(item) => {
                  setFormError('');
                  setEditorMode({ contentType: 'DINING_ITEM', item });
                }}
                onPublish={(item) =>
                  runTransition('DINING_ITEM', item, publishAdminContentItem, 'Menu item published.')
                }
                onUnpublish={(item) =>
                  runTransition('DINING_ITEM', item, unpublishAdminContentItem, 'Menu item unpublished to draft.')
                }
                onArchive={(item) =>
                  runTransition('DINING_ITEM', item, archiveAdminContentItem, 'Menu item archived.')
                }
                onRestore={(item) =>
                  runTransition('DINING_ITEM', item, restoreAdminContentItem, 'Menu item restored to draft.')
                }
              />

              <SortOrderEditor
                items={menuItems}
                busy={actionBusyId === 'reorder'}
                onReorder={(payload) => handleReorder('DINING_ITEM', payload)}
              />
            </section>
          )}
        </>
      )}

      <OptimisticConflictDialog
        open={conflictState.open}
        message={conflictState.message}
        onClose={() => setConflictState({ open: false, message: '', target: null })}
        onReload={async () => {
          const target = conflictState.target;
          setConflictState({ open: false, message: '', target: null });
          await loadContent();
          if (target?.item?.id) {
            try {
              const fresh = await getAdminContentItem(target.contentType, target.item.id);
              setEditorMode({ contentType: target.contentType, item: fresh });
            } catch {
              // Item may have been archived or removed
            }
          }
        }}
      />
    </div>
  );
}

export default AdminContentPage;
