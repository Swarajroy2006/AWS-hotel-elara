import { useCallback, useEffect, useState } from 'react';
import {
  ArchiveIcon,
  ArrowCounterClockwiseIcon,
  FloppyDiskIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '@phosphor-icons/react';
import Button from '../../components/common/Button.jsx';
import ModalDialog from '../../components/common/ModalDialog.jsx';
import LoadingSkeleton from '../../components/admin/LoadingSkeleton.jsx';
import StatusBadge from '../../components/admin/StatusBadge.jsx';
import { ALL_ROOM_AMENITIES } from '../../constants/roomCatalog.js';
import ConfirmActionDialog from '../../components/admin/ConfirmActionDialog.jsx';
import AssetImage from '../../components/common/AssetImage.jsx';
import {
  deleteAdminRoomImage,
  getAdminRooms,
  saveAdminRoom,
  setAdminRoomStatus,
  uploadAdminRoomImage,
} from '../../services/api/adminService.js';
import { formatCurrency } from '../../utils/formatters.js';

const EMPTY_ROOM = {
  name: '',
  category: '',
  tagline: '',
  description: '',
  pricePerNight: '',
  maxOccupancy: '2',
  bedType: '',
  numberOfBeds: '1',
  roomSizeSqFt: '',
  roomSizeLabel: '',
  floor: '',
  view: '',
  selectedAmenities: [],
  customAmenities: '',
  features: '',
  featured: false,
};

function AdminRoomsPage() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingRoom, setEditingRoom] = useState(null);
  const [roomFormOpen, setRoomFormOpen] = useState(false);
  const [roomForm, setRoomForm] = useState(EMPTY_ROOM);
  const [roomSearch, setRoomSearch] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadRooms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const inventory = await getAdminRooms();
      setRooms(inventory);
      setEditingRoom((current) =>
        current ? inventory.find((room) => room.roomId === current.roomId) || current : current
      );
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Rooms could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  const openNewRoom = () => {
    setEditingRoom(null);
    setRoomForm(EMPTY_ROOM);
    setRoomFormOpen(true);
    setError('');
  };

  const openEditRoom = (room) => {
    const roomAmenities = Array.isArray(room.amenities) ? room.amenities : [];
    const selectedAmenities = roomAmenities.filter((item) => ALL_ROOM_AMENITIES.includes(item));
    const customAmenities = roomAmenities.filter((item) => !ALL_ROOM_AMENITIES.includes(item)).join(', ');

    setEditingRoom(room);
    setRoomFormOpen(true);
    setRoomForm({
      ...EMPTY_ROOM,
      ...room,
      selectedAmenities,
      customAmenities,
      features: (room.features || []).join('\n'),
    });
    setError('');
  };

  const toggleAmenity = (amenity) => {
    setRoomForm((current) => {
      const exists = current.selectedAmenities.includes(amenity);
      return {
        ...current,
        selectedAmenities: exists
          ? current.selectedAmenities.filter((item) => item !== amenity)
          : [...current.selectedAmenities, amenity],
      };
    });
  };

  const saveRoom = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    const customList = roomForm.customAmenities
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const amenities = [...new Set([...roomForm.selectedAmenities, ...customList])];
    const payload = {
      name: roomForm.name,
      category: roomForm.category,
      tagline: roomForm.tagline,
      description: roomForm.description,
      pricePerNight: Number(roomForm.pricePerNight),
      maxOccupancy: Number(roomForm.maxOccupancy),
      bedType: roomForm.bedType,
      numberOfBeds: Number(roomForm.numberOfBeds),
      roomSizeSqFt: Number(roomForm.roomSizeSqFt),
      roomSizeLabel: roomForm.roomSizeLabel,
      floor: roomForm.floor,
      view: roomForm.view,
      amenities,
      features: roomForm.features.split('\n').map((item) => item.trim()).filter(Boolean),
      featured: Boolean(roomForm.featured),
    };
    try {
      await saveAdminRoom(payload, editingRoom?.roomId);
      setNotice(editingRoom ? 'Room details saved.' : 'Room added to the active inventory.');
      setEditingRoom(null);
      setRoomFormOpen(false);
      await loadRooms();
    } catch (requestError) {
      setError(
        requestError.response?.data?.error?.fields?.map((field) => field.message).join(' ') ||
          requestError.response?.data?.error?.message ||
          'Room details could not be saved.'
      );
    } finally {
      setSaving(false);
    }
  };

  const changeRoomStatus = (room) => {
    const status = room.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE';
    const action = status === 'ARCHIVED' ? 'Archive' : 'Restore';
    setPendingConfirm({
      title: `${action} ${room.name}?`,
      description: 'Existing booking history will be preserved.',
      confirmLabel: action,
      onConfirm: async () => {
        setError('');
        setNotice('');
        try {
          await setAdminRoomStatus(room.roomId, status);
          setNotice(`${room.name} ${status === 'ACTIVE' ? 'restored to' : 'removed from'} active inventory.`);
          await loadRooms();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message || 'Room could not be archived.');
        }
      },
    });
  };

  const uploadImage = async (roomId, file) => {
    if (!file) return;
    setError('');
    setNotice('');
    setUploadingImage(true);
    try {
      await uploadAdminRoomImage(roomId, file);
      setNotice('Room image uploaded to Cloudinary.');
      await loadRooms();
    } catch (requestError) {
      setError(requestError.response?.data?.error?.message || 'Room photograph could not be uploaded.');
    } finally {
      setUploadingImage(false);
    }
  };

  const removeImage = (room, image) => {
    setPendingConfirm({
      title: 'Delete room photograph?',
      description: 'This photograph will be removed from the room gallery.',
      confirmLabel: 'Delete photograph',
      onConfirm: async () => {
        setError('');
        try {
          await deleteAdminRoomImage(room.roomId, image.key);
          setNotice('Room photograph deleted.');
          await loadRooms();
        } catch (requestError) {
          setError(requestError.response?.data?.error?.message || 'Room photograph could not be deleted.');
        }
      },
    });
  };

  const closeRoomModal = () => {
    if (saving || uploadingImage) return;
    setEditingRoom(null);
    setRoomForm(EMPTY_ROOM);
    setRoomFormOpen(false);
    setError('');
  };

  const visibleRooms = rooms.filter((room) =>
    `${room.name} ${room.category} ${room.roomId}`.toLowerCase().includes(roomSearch.toLowerCase())
  );

  return (
    <div className="max-w-7xl space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b elara-hairline pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-ui text-sm font-medium text-elara-gold">Inventory</p>
          <h2 className="mt-1 font-display text-3xl text-elara-dark">Rooms and suites</h2>
          <p className="mt-1 text-sm text-elara-muted">Archived rooms retain their historical bookings.</p>
        </div>
        <Button type="button" onClick={openNewRoom} variant="primary" size="sm">
          <PlusIcon className="h-4 w-4" aria-hidden="true" />
          Add a room
        </Button>
      </header>

      {!roomFormOpen && error && (
        <div role="alert" className="flex items-start justify-between gap-4 rounded-sm border border-red-300 bg-red-50 p-4 text-sm text-red-900">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="font-medium underline">Dismiss</button>
        </div>
      )}
      {notice && (
        <p role="status" className="rounded-sm border border-green-300 bg-green-50 p-4 text-sm text-green-900">
          {notice}
        </p>
      )}

      {loading ? (
        <LoadingSkeleton rows={6} label="Loading live room inventory…" />
      ) : (
        <section className="space-y-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label htmlFor="room-search" className="sr-only">Search rooms</label>
            <div className="relative w-full sm:max-w-sm">
              <MagnifyingGlassIcon
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-elara-muted"
                aria-hidden="true"
              />
              <input
                id="room-search"
                value={roomSearch}
                onChange={(event) => setRoomSearch(event.target.value)}
                placeholder="Search rooms"
                className="w-full rounded-lg border border-elara-forest/20 bg-white py-2.5 pl-10 pr-3.5 text-sm text-elara-dark transition-colors focus:border-elara-forest focus:outline-none"
              />
            </div>
            <span className="self-center text-sm text-elara-muted">{visibleRooms.length} rooms</span>
          </div>
          <div className="overflow-x-auto rounded-xl border elara-hairline bg-white shadow-card">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-elara-ivory text-xs font-medium text-elara-muted">
                <tr>
                  <th className="px-4 py-3">Room</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Rate</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y elara-hairline">
                {visibleRooms.map((room) => (
                  <tr key={room.roomId} className="transition-colors hover:bg-elara-ivory/40">
                    <td className="px-4 py-4 font-medium text-elara-dark">{room.name}</td>
                    <td className="px-4 py-4 text-elara-muted">{room.category}</td>
                    <td className="px-4 py-4 text-elara-dark">{formatCurrency(room.pricePerNight)} / night</td>
                    <td className="px-4 py-4 text-elara-muted">{room.maxOccupancy} guests</td>
                    <td className="px-4 py-4">
                      <StatusBadge status={room.status} />
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        {room.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => openEditRoom(room)}
                            className="inline-flex items-center gap-1.5 rounded-lg border elara-hairline bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:border-elara-forest/30 hover:bg-elara-ivory"
                          >
                            <PencilSimpleIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => changeRoomStatus(room)}
                          className={
                            room.status === 'ACTIVE'
                              ? 'inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 font-ui text-xs font-medium text-red-800 transition-colors hover:bg-red-50'
                              : 'inline-flex items-center gap-1.5 rounded-lg border border-elara-forest/30 bg-white px-3 py-1.5 font-ui text-xs font-medium text-elara-forest transition-colors hover:bg-elara-ivory'
                          }
                        >
                          {room.status === 'ACTIVE' ? (
                            <ArchiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ArrowCounterClockwiseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{room.status === 'ACTIVE' ? 'Archive' : 'Restore'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visibleRooms.length === 0 && <p className="p-8 text-center text-sm text-elara-muted">No rooms match this search.</p>}
          </div>
        </section>
      )}

      <ModalDialog
        open={roomFormOpen}
        onClose={closeRoomModal}
        canClose={!saving && !uploadingImage && !pendingConfirm}
        closeOnBackdrop={!saving && !uploadingImage && !pendingConfirm}
        labelledBy="room-editor-modal-title"
        className="max-w-3xl rounded-2xl border elara-hairline bg-white p-0 shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b elara-hairline bg-white px-6 py-5">
          <div>
            <p className="font-ui text-xs font-medium text-elara-gold">
              {editingRoom ? 'Room details' : 'New room'}
            </p>
            <h3 id="room-editor-modal-title" className="mt-0.5 font-display text-2xl text-elara-dark">
              {editingRoom ? `Edit ${editingRoom.name}` : 'Add a room'}
            </h3>
          </div>
          <button
            type="button"
            onClick={closeRoomModal}
            disabled={saving || uploadingImage}
            aria-label="Close room editor"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border elara-hairline text-elara-muted transition-colors hover:bg-elara-ivory hover:text-elara-dark disabled:opacity-50"
          >
            <XIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 p-6">
          {error && (
            <div role="alert" className="flex items-start justify-between gap-4 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-900">
              <span>{error}</span>
              <button type="button" onClick={() => setError('')} aria-label="Dismiss error" className="font-medium underline">Dismiss</button>
            </div>
          )}

          <form onSubmit={saveRoom} className="grid gap-4 md:grid-cols-2">
            {[
              ['name', 'Room name'],
              ['category', 'Category'],
              ['tagline', 'Short description'],
              ['bedType', 'Bed configuration'],
              ['pricePerNight', 'Price per night (INR)', 'number'],
              ['maxOccupancy', 'Guest capacity', 'number'],
              ['numberOfBeds', 'Number of beds', 'number'],
              ['roomSizeSqFt', 'Room size (sq ft)', 'number'],
              ['roomSizeLabel', 'Room size label'],
              ['floor', 'Floor or wing'],
              ['view', 'Room view'],
            ].map(([field, label, type = 'text']) => (
              <label key={field} className="text-sm text-elara-muted">
                {label}
                <input
                  type={type}
                  min={type === 'number' ? '1' : undefined}
                  step={field === 'pricePerNight' || field === 'roomSizeSqFt' ? '0.01' : undefined}
                  value={roomForm[field]}
                  onChange={(event) => setRoomForm({ ...roomForm, [field]: event.target.value })}
                  className="mt-1.5 w-full rounded-lg border border-elara-forest/20 px-3 py-2.5 text-elara-dark transition-colors focus:border-elara-forest focus:outline-none"
                  required={!['tagline', 'roomSizeLabel', 'floor', 'view'].includes(field)}
                />
              </label>
            ))}
            <label className="text-sm text-elara-muted md:col-span-2">
              Full description
              <textarea
                value={roomForm.description}
                onChange={(event) => setRoomForm({ ...roomForm, description: event.target.value })}
                rows={3}
                required
                className="mt-1.5 w-full rounded-lg border border-elara-forest/20 px-3 py-2.5 text-elara-dark transition-colors focus:border-elara-forest focus:outline-none"
              />
            </label>
            <fieldset className="rounded-xl border elara-hairline bg-elara-ivory/35 p-4 md:col-span-2">
              <legend className="px-1 text-sm font-medium text-elara-dark">Amenities</legend>
              <div className="mt-2 grid gap-2.5 sm:grid-cols-2 md:grid-cols-4">
                {ALL_ROOM_AMENITIES.map((amenity) => {
                  const checked = roomForm.selectedAmenities.includes(amenity);
                  return (
                    <label
                      key={amenity}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors ${
                        checked
                          ? 'border-elara-forest bg-elara-forest/5 font-medium text-elara-dark'
                          : 'border-elara-forest/15 bg-white text-elara-charcoal hover:border-elara-forest/35'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAmenity(amenity)}
                        className="h-4 w-4 rounded border-elara-forest/30 accent-elara-forest"
                      />
                      <span>{amenity}</span>
                    </label>
                  );
                })}
              </div>
              <label className="mt-4 block text-sm text-elara-muted">
                Additional amenities (comma-separated, optional)
                <input
                  value={roomForm.customAmenities}
                  onChange={(event) => setRoomForm({ ...roomForm, customAmenities: event.target.value })}
                  placeholder="e.g. Private Balcony, Garden View"
                  className="mt-1.5 w-full rounded-lg border border-elara-forest/20 bg-white px-3 py-2.5 text-elara-dark transition-colors focus:border-elara-forest focus:outline-none"
                />
              </label>
            </fieldset>
            <label className="text-sm text-elara-muted md:col-span-2">
              Room features (one per line)
              <textarea
                value={roomForm.features}
                onChange={(event) => setRoomForm({ ...roomForm, features: event.target.value })}
                rows={3}
                className="mt-1.5 w-full rounded-lg border border-elara-forest/20 px-3 py-2.5 text-elara-dark transition-colors focus:border-elara-forest focus:outline-none"
              />
            </label>
            <div className="text-sm text-elara-muted md:col-span-2">
              <label htmlFor="room-image-upload">Upload room image</label>
              <input
                id="room-image-upload"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={!editingRoom || uploadingImage}
                onChange={(event) => {
                  uploadImage(editingRoom?.roomId, event.target.files?.[0]);
                  event.target.value = '';
                }}
                className="mt-1.5 block w-full rounded-lg border border-elara-forest/20 px-3 py-2.5 text-elara-dark file:mr-3 file:rounded-md file:border-0 file:bg-elara-ivory file:px-3 file:py-1.5 file:text-elara-forest"
              />
              <p className="mt-1 text-xs text-elara-muted">
                {uploadingImage
                  ? 'Uploading image…'
                  : editingRoom
                    ? 'JPEG, PNG, WebP, or AVIF; maximum 5 MB. Images are stored in Cloudinary.'
                    : 'Save the room before uploading an image.'}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm text-elara-dark md:col-span-2">
              <input
                type="checkbox"
                checked={Boolean(roomForm.featured)}
                onChange={(event) => setRoomForm({ ...roomForm, featured: event.target.checked })}
              />
              Feature this room
            </label>
            <div className="flex flex-wrap justify-end gap-3 border-t elara-hairline pt-4 md:col-span-2">
              <Button type="button" onClick={closeRoomModal} variant="outline" size="md" disabled={saving || uploadingImage}>
                <XIcon className="h-4 w-4" aria-hidden="true" />
                Close
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={saving || uploadingImage}>
                <FloppyDiskIcon className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving…' : 'Save room'}
              </Button>
            </div>
          </form>

          {editingRoom && editingRoom.status === 'ACTIVE' && (
            <section className="border-t elara-hairline pt-6">
              <h4 className="font-display text-xl text-elara-dark">Room photographs</h4>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {(editingRoom.images || []).map((image) => (
                  <figure key={image.key} className="relative overflow-hidden rounded-lg border elara-hairline bg-elara-ivory/30 p-2">
                    <AssetImage src={image.url} alt={`${editingRoom.name} room`} loading="lazy" className="aspect-[4/3] w-full rounded-md object-cover" />
                    <button
                      type="button"
                      onClick={() => removeImage(editingRoom, image)}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-800 transition-colors hover:bg-red-50"
                    >
                      <TrashIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Delete image</span>
                    </button>
                  </figure>
                ))}
                {!(editingRoom.images || []).length && (
                  <p className="text-sm text-elara-muted">No photographs are attached to this room.</p>
                )}
              </div>
            </section>
          )}
        </div>
      </ModalDialog>

      <ConfirmActionDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title || ''}
        description={pendingConfirm?.description}
        confirmLabel={pendingConfirm?.confirmLabel || 'Confirm'}
        busy={confirmBusy}
        backdropClassName="z-[60]"
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm?.onConfirm) return;
          setConfirmBusy(true);
          try {
            await pendingConfirm.onConfirm();
            setPendingConfirm(null);
          } finally {
            setConfirmBusy(false);
          }
        }}
      />
    </div>
  );
}

export default AdminRoomsPage;
