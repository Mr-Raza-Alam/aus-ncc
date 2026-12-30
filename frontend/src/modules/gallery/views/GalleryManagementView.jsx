import { useState, useEffect, useCallback } from 'react';
import Modal from '../../../components/Modal/Modal';
import Loader from '../../../components/Loader/Loader';
import { useAuth } from '../../../shared/auth/AuthContext';
import { compressImage, COMPRESSION_PROFILES } from '../../../shared/utils/mediaCompressor';
import { useUrlTab } from '../../../shared/utils/navigation';
import galleryApi from '../services/galleryApi';
import './GalleryManagementView.css';

const MAX_REVIEW_CHARS = 250;
const TRAINING_VIDEO_CATEGORIES = ['Dress', 'PT', 'Drill', 'Sports', 'Weapons', 'SSB', 'YEP', 'B-Cert', 'C-Cert'];
const MAX_VIDEOS_PER_CATEGORY = 8;

const DRESS_GUIDE_SLOTS = [
  { key: 'tracksuit', label: 'Tracksuit' },
  { key: 'khaki', label: 'Khaki Parade' },
  { key: 'ceremonial', label: 'Ceremonial' },
];

const REFRESHMENT_SLOTS = [
  {
    key: 'nutrition',
    label: 'Nutritional Replenishment',
    desc: 'Wholesome energy boost directly following demanding physical drill.',
  },
  {
    key: 'mentorship',
    label: 'Mentorship Circle',
    desc: 'Informal interactions between SUOs, UOs, and first-year recruits.',
  },
  {
    key: 'accountability',
    label: 'Accountability',
    desc: 'Every serving is verified against attendance to ensure orderly distribution.',
  },
];

const MAX_CAMP_DESC_CHARS = 1500;

const TAB_GROUPS = [
  { key: 'landing', label: 'Landing Page', defaultTab: 'glimpses', tabs: ['glimpses', 'refreshment', 'camps', 'reviews'] },
  { key: 'field', label: 'Field Guide', defaultTab: 'dress', tabs: ['dress', 'videos'] },
  { key: 'force', label: 'Force Guide', defaultTab: 'fg_ncc', tabs: ['fg_ncc', 'fg_army'] },
];

const FORCE_GUIDE_NCC_SLOTS = [
  { key: 'ncc_structure', label: 'NCC Structure', desc: 'Directorates, Groups & Battalion chart (image or PDF).' },
  { key: 'ncc_ranks', label: 'NCC Ranks', desc: 'NCC cadet rank hierarchy & insignia (image or PDF).' },
];

const FORCE_GUIDE_ARMY_SLOTS = [
  { key: 'army_structure', label: 'Army Structure', desc: 'Indian Army command & formation chart (image or PDF).' },
  { key: 'army_ranks', label: 'Army Ranks', desc: 'Commissioned, JCO & NCO ranks with insignia (image or PDF).' },
];

const EMPTY_FORCE_LEADERSHIP = {
  shared: {
    defenceMinister: '',
    cds: '',
    coas: '',
    dgNcc: '',
    adgNer: '',
    groupCommander: '',
  },
  units: {
    '3AB': { co: '', ao: '', sm: '', trgJco: '', trgGci: '' },
    '62AB': { co: '', ao: '', sm: '', trgGci: '' },
  },
};

export default function GalleryManagementView() {
  const { user, activeUnit } = useAuth();
  const isLeadAdmin = user?.roles?.includes('lead_admin') ?? false;
  const currentUnit = isLeadAdmin ? (activeUnit || user?.unit || '3AB') : (user?.unit || '3AB');
  const [activeTab, setActiveTab] = useUrlTab('glimpses', [
    'glimpses',
    'refreshment',
    'camps',
    'reviews',
    'dress',
    'videos',
    'fg_ncc',
    'fg_army',
  ]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  // Data
  const [glimpses, setGlimpses] = useState([]);
  const [camps, setCamps] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [videos, setVideos] = useState([]);
  const [dressItems, setDressItems] = useState([]);
  const [refreshmentItems, setRefreshmentItems] = useState([]);
  const [forceAssets, setForceAssets] = useState([]);
  const [forceLeadership, setForceLeadership] = useState(EMPTY_FORCE_LEADERSHIP);
  const [uploadingForceKey, setUploadingForceKey] = useState('');
  const [savingLeadership, setSavingLeadership] = useState(false);
  const [dressWingTab, setDressWingTab] = useState('SD'); // 'SD' | 'SW'
  const [uploadingDressKey, setUploadingDressKey] = useState('');
  const [uploadingRefreshmentKey, setUploadingRefreshmentKey] = useState('');
  const [previewDress, setPreviewDress] = useState(null);
  const [featuredCount, setFeaturedCount] = useState(0);
  const [maxFeatured, setMaxFeatured] = useState(20);

  // Reusable Search & Tab Filters
  const [search, setSearch] = useState('');
  const [reviewStatusFilter, setReviewStatusFilter] = useState('all');
  const [videoCatFilter, setVideoCatFilter] = useState('All');

  // Tab 4: Training Video modal
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [videoForm, setVideoForm] = useState({ category: 'Dress', url: '' });
  const [savingVideo, setSavingVideo] = useState(false);

  // Reusable Confirm Delete Modal
  const [deleteTarget, setDeleteTarget] = useState(null); // { type, id, label }
  const [deleting, setDeleting] = useState(false);

  // Tab 1: Glimpse modals
  const [showAddGlimpse, setShowAddGlimpse] = useState(false);
  const [glimpseForm, setGlimpseForm] = useState({ title: '', file: null });
  const [editGlimpse, setEditGlimpse] = useState(null);
  const [editGlimpseTitle, setEditGlimpseTitle] = useState('');
  const [uploading, setUploading] = useState(false);

  // Tab 2: Camp modals
  const [showCampModal, setShowCampModal] = useState(false);
  const [editingCamp, setEditingCamp] = useState(null);
  const [campForm, setCampForm] = useState({
    title: '',
    subtitle: '',
    desc: '',
    instagram: '',
    twitter: '',
    coverFile: null,
  });
  const [savingCamp, setSavingCamp] = useState(false);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');

  useEffect(() => {
    if (!campForm.coverFile) {
      setCoverPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(campForm.coverFile);
    setCoverPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [campForm.coverFile]);

  // Tab 3: Add Review modal
  const [showAddReview, setShowAddReview] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    name: '',
    rank: 'Cadet',
    unit: '3 Assam Bn NCC (SD)',
    year: '2025-26',
    camp: '',
    comment: '',
    status: 'pending',
  });
  const [savingReview, setSavingReview] = useState(false);

  const showNotice = useCallback((type, text) => {
    setBanner({ type, text });
    setTimeout(() => setBanner(null), 4000);
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [gList, cList, rRes, vList, dList, refList, fgRes] = await Promise.all([
        galleryApi.listGlimpses(),
        galleryApi.listCamps(),
        galleryApi.listReviews('all'),
        galleryApi.listTrainingVideos('All').catch(() => []),
        galleryApi.listDressGuide().catch(() => []),
        galleryApi.listRefreshment().catch(() => []),
        galleryApi.getForceGuide().catch(() => ({ assets: [], leadership: EMPTY_FORCE_LEADERSHIP })),
      ]);
      setGlimpses(gList);
      setCamps(cList);
      setReviews(rRes.reviews || []);
      setVideos(vList);
      setDressItems(Array.isArray(dList) ? dList : []);
      setRefreshmentItems(Array.isArray(refList) ? refList : []);
      setForceAssets(Array.isArray(fgRes?.assets) ? fgRes.assets : []);
      setForceLeadership({
        shared: { ...EMPTY_FORCE_LEADERSHIP.shared, ...(fgRes?.leadership?.shared || {}) },
        units: {
          '3AB': { ...EMPTY_FORCE_LEADERSHIP.units['3AB'], ...(fgRes?.leadership?.units?.['3AB'] || {}) },
          '62AB': { ...EMPTY_FORCE_LEADERSHIP.units['62AB'], ...(fgRes?.leadership?.units?.['62AB'] || {}) },
        },
      });
      setFeaturedCount(rRes.featuredCount || 0);
      setMaxFeatured(rRes.maxFeatured || 20);
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Helper: Compress image via mediaCompressor.js & upload directly to Cloudflare R2
  const compressAndUploadImage = async (file, folder = 'glimpses', campSlug = 'camp') => {
    const compressed = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);
    const mimeType = compressed.type || 'image/jpeg';
    const { uploadUrl, r2Key, publicUrl } = await galleryApi.getUploadUrl({
      folder,
      campSlug,
      mimeType,
      fileName: compressed.name || file.name,
    });
    await galleryApi.uploadToPresignedUrl(uploadUrl, compressed, mimeType);
    return { r2Key, fileUrl: publicUrl };
  };

  // ── Tab 1 Handlers ────────────────────────────────────────────────────────
  const handleAddGlimpse = async (e) => {
    e.preventDefault();
    if (!glimpseForm.title.trim() || !glimpseForm.file) {
      showNotice('error', 'Please enter a short caption and choose an image.');
      return;
    }
    setUploading(true);
    try {
      const { r2Key, fileUrl } = await compressAndUploadImage(glimpseForm.file, 'glimpses');
      await galleryApi.createGlimpse({
        title: glimpseForm.title.trim(),
        r2Key,
        fileUrl,
        isVisible: true,
      });
      showNotice('success', 'Photo compressed & uploaded to Cloudflare R2!');
      setShowAddGlimpse(false);
      setGlimpseForm({ title: '', file: null });
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveGlimpseTitle = async (e) => {
    e.preventDefault();
    if (!editGlimpse || !editGlimpseTitle.trim()) return;
    try {
      await galleryApi.updateGlimpse(editGlimpse._id, { title: editGlimpseTitle.trim() });
      showNotice('success', 'Caption updated.');
      setEditGlimpse(null);
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    }
  };

  const handleReplaceGlimpseImage = async (item, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { r2Key, fileUrl } = await compressAndUploadImage(file, 'glimpses');
      await galleryApi.updateGlimpse(item._id, { r2Key, fileUrl });
      showNotice('success', 'Photo replaced (old file removed from R2).');
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleToggleGlimpse = async (item) => {
    try {
      await galleryApi.updateGlimpse(item._id, { isVisible: !item.isVisible });
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    }
  };

  const handleReorderGlimpse = async (id, direction) => {
    try {
      const updated = await galleryApi.reorderGlimpse(id, direction);
      setGlimpses(updated);
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    }
  };

  // ── Tab 2 Handlers ────────────────────────────────────────────────────────
  const openEditCamp = (camp) => {
    setEditingCamp(camp);
    setCampForm({
      title: camp.title || '',
      subtitle: camp.subtitle || '',
      desc: camp.desc || '',
      instagram: camp.socialLinks?.instagram || '',
      twitter: camp.socialLinks?.twitter || '',
      coverFile: null,
    });
    setShowCampModal(true);
  };

  const openAddCamp = () => {
    setEditingCamp(null);
    setCampForm({
      title: '',
      subtitle: '',
      desc: '',
      instagram: '',
      twitter: '',
      coverFile: null,
    });
    setShowCampModal(true);
  };

  const handleSaveCamp = async (e) => {
    e.preventDefault();
    if (!campForm.title.trim()) return;
    if (!editingCamp && !campForm.coverFile) {
      showNotice('error', 'Please choose a cover image for the new camp.');
      return;
    }
    setSavingCamp(true);
    try {
      let coverPatch = {};
      if (campForm.coverFile) {
        const uploaded = await compressAndUploadImage(
          campForm.coverFile,
          'camps',
          editingCamp?.slug || campForm.title
        );
        coverPatch = { coverR2Key: uploaded.r2Key, coverUrl: uploaded.fileUrl };
      }

      const payload = {
        title: campForm.title.trim(),
        subtitle: campForm.subtitle.trim(),
        desc: campForm.desc.trim(),
        socialLinks: {
          instagram: campForm.instagram.trim(),
          twitter: campForm.twitter.trim(),
        },
        ...coverPatch,
      };

      if (editingCamp) {
        await galleryApi.updateCamp(editingCamp._id, payload);
        showNotice('success', 'Camp details & social links updated!');
      } else {
        await galleryApi.createCamp(payload);
        showNotice('success', 'New camp card created!');
      }
      setShowCampModal(false);
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setSavingCamp(false);
    }
  };

  const handleReplaceCampCoverImmediate = async (camp, file) => {
    if (!camp || !file) return;
    setUploading(true);
    try {
      const uploaded = await compressAndUploadImage(file, 'camps', camp.slug || camp.title);
      const res = await galleryApi.updateCamp(camp._id, {
        coverR2Key: uploaded.r2Key,
        coverUrl: uploaded.fileUrl,
      });
      if (res?.data) {
        setEditingCamp(res.data);
      }
      await loadAll();
      showNotice('success', 'Camp cover photo updated!');
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleAddExtraCampPhoto = async (camp, file) => {
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await compressAndUploadImage(file, 'camps', camp.slug);
      const res = await galleryApi.updateCamp(camp._id, {
        addGalleryImages: [uploaded],
      });
      if (res?.data) {
        setEditingCamp(res.data);
      }
      await loadAll();
      showNotice('success', 'Gallery photo added to camp popup.');
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveExtraCampPhoto = async (camp, img) => {
    setUploading(true);
    try {
      const keyOrUrl = img.r2Key || img.fileUrl;
      const res = await galleryApi.updateCamp(camp._id, { removeGalleryKeyOrUrl: keyOrUrl });
      if (res?.data) {
        setEditingCamp(res.data);
      }
      await loadAll();
      showNotice('success', 'Photo removed from camp gallery.');
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleToggleCamp = async (camp) => {
    try {
      await galleryApi.updateCamp(camp._id, { isVisible: !camp.isVisible });
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    }
  };

  // ── Tab 3 Handlers ────────────────────────────────────────────────────────
  const handleAddReview = async (e) => {
    e.preventDefault();
    if (!reviewForm.name.trim() || !reviewForm.comment.trim()) return;
    setSavingReview(true);
    try {
      await galleryApi.createReview(reviewForm);
      showNotice('success', 'Cadet review added!');
      setShowAddReview(false);
      setReviewForm({
        name: '',
        rank: 'Cadet',
        unit: '3 Assam Bn NCC (SD)',
        year: '2025-26',
        camp: '',
        comment: '',
        status: 'pending',
      });
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setSavingReview(false);
    }
  };

  const handleToggleFeatureReview = async (review) => {
    const nextStatus = review.status === 'featured' ? 'hidden' : 'featured';
    try {
      await galleryApi.updateReviewStatus(review._id, nextStatus);
      showNotice(
        'success',
        nextStatus === 'featured'
          ? 'Review featured on Landing Page!'
          : 'Review removed from Landing Page.'
      );
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    }
  };

  // ── Tab 4: Training Videos Handlers ───────────────────────────────────────
  const openAddVideoModal = (defaultCat = 'Dress') => {
    setEditingVideo(null);
    setVideoForm({ category: defaultCat === 'All' ? 'Dress' : defaultCat, url: '' });
    setShowVideoModal(true);
  };

  const openEditVideoModal = (video) => {
    setEditingVideo(video);
    setVideoForm({ category: video.category, url: video.url });
    setShowVideoModal(true);
  };

  const handleSaveVideo = async (e) => {
    e.preventDefault();
    if (!videoForm.url.trim()) {
      showNotice('error', 'Please paste a valid YouTube video URL.');
      return;
    }
    setSavingVideo(true);
    try {
      if (editingVideo) {
        await galleryApi.updateTrainingVideo(editingVideo._id, {
          category: videoForm.category,
          url: videoForm.url.trim(),
        });
        showNotice('success', `${videoForm.category} video updated.`);
      } else {
        await galleryApi.createTrainingVideo({
          category: videoForm.category,
          url: videoForm.url.trim(),
        });
        showNotice('success', `Video added to ${videoForm.category}.`);
      }
      setShowVideoModal(false);
      setEditingVideo(null);
      setVideoForm({ category: 'Dress', url: '' });
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setSavingVideo(false);
    }
  };

  const handleDressUpload = async (wing, dressType, file) => {
    if (!file) return;
    const slotKey = `${wing}-${dressType}`;
    setUploadingDressKey(slotKey);
    try {
      const origKB = Math.round(file.size / 1024);
      const compressed = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);
      const compKB = Math.round(compressed.size / 1024);
      const mimeType = compressed.type || 'image/jpeg';
      const { uploadUrl, r2Key, publicUrl } = await galleryApi.getUploadUrl({
        folder: 'dress',
        campSlug: slotKey.toLowerCase(),
        mimeType,
        fileName: compressed.name || file.name,
      });
      await galleryApi.uploadToPresignedUrl(uploadUrl, compressed, mimeType);
      await galleryApi.saveDressGuideItem(wing, dressType, {
        r2Key,
        fileUrl: publicUrl,
      });
      showNotice(
        'success',
        `${wing} ${dressType} image saved (${origKB} KB → ${compKB} KB after compression).`
      );
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message || 'Failed to upload dress guide image.');
    } finally {
      setUploadingDressKey('');
    }
  };

  const handleRefreshmentUpload = async (slotKey, slotLabel, file) => {
    if (!file) return;
    setUploadingRefreshmentKey(slotKey);
    try {
      const origKB = Math.round(file.size / 1024);
      const compressed = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);
      const compKB = Math.round(compressed.size / 1024);
      const mimeType = compressed.type || 'image/jpeg';
      const { uploadUrl, r2Key, publicUrl } = await galleryApi.getUploadUrl({
        folder: 'refreshment',
        campSlug: slotKey,
        mimeType,
        fileName: compressed.name || file.name,
      });
      await galleryApi.uploadToPresignedUrl(uploadUrl, compressed, mimeType);
      await galleryApi.saveRefreshmentItem(slotKey, {
        r2Key,
        fileUrl: publicUrl,
      });
      showNotice(
        'success',
        `${slotLabel} photo saved (${origKB} KB → ${compKB} KB after compression).`
      );
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message || 'Failed to upload refreshment photo.');
    } finally {
      setUploadingRefreshmentKey('');
    }
  };

  const handleForceGuideUpload = async (slotKey, slotLabel, file) => {
    if (!file) return;
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (isPdf && file.size > 2 * 1024 * 1024) {
      showNotice('error', 'PDF file must be 2 MB or smaller.');
      return;
    }
    setUploadingForceKey(slotKey);
    try {
      let uploadBody = file;
      let mimeType = 'application/pdf';
      let summaryNote = `${Math.round(file.size / 1024)} KB PDF`;

      if (!isPdf) {
        const origKB = Math.round(file.size / 1024);
        const compressed = await compressImage(file, COMPRESSION_PROFILES.PARADE_PHOTO);
        if (compressed.size > 2 * 1024 * 1024) {
          showNotice('error', 'Compressed image exceeds 2 MB. Please choose a smaller image.');
          return;
        }
        const compKB = Math.round(compressed.size / 1024);
        uploadBody = compressed;
        mimeType = compressed.type || 'image/jpeg';
        summaryNote = `${origKB} KB → ${compKB} KB`;
      }

      const { uploadUrl, r2Key, publicUrl } = await galleryApi.getUploadUrl({
        folder: 'force_guide',
        campSlug: slotKey,
        mimeType,
        fileName: uploadBody.name || file.name,
      });
      await galleryApi.uploadToPresignedUrl(uploadUrl, uploadBody, mimeType);
      await galleryApi.saveForceGuideAsset(slotKey, {
        r2Key,
        fileUrl: publicUrl,
        fileType: isPdf ? 'pdf' : 'image',
        fileName: file.name,
      });
      showNotice('success', `${slotLabel} saved (${summaryNote}).`);
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message || 'Failed to upload Force Guide file.');
    } finally {
      setUploadingForceKey('');
    }
  };

  const handleSaveForceLeadership = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setSavingLeadership(true);
    try {
      const payload = isLeadAdmin
        ? forceLeadership
        : {
            shared: forceLeadership.shared,
            units: { [currentUnit]: forceLeadership.units[currentUnit] },
          };
      await galleryApi.saveForceGuideLeadership(payload);
      showNotice('success', 'Leadership details saved.');
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message || 'Failed to save leadership details.');
    } finally {
      setSavingLeadership(false);
    }
  };

  // ── Shared Delete Handler ─────────────────────────────────────────────────
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'glimpse') {
        await galleryApi.deleteGlimpse(deleteTarget.id);
      } else if (deleteTarget.type === 'camp') {
        await galleryApi.deleteCamp(deleteTarget.id);
      } else if (deleteTarget.type === 'review') {
        await galleryApi.deleteReview(deleteTarget.id);
      } else if (deleteTarget.type === 'video') {
        await galleryApi.deleteTrainingVideo(deleteTarget.id);
      } else if (deleteTarget.type === 'dress') {
        await galleryApi.deleteDressGuideItem(deleteTarget.wing, deleteTarget.dressType);
      } else if (deleteTarget.type === 'refreshment') {
        await galleryApi.deleteRefreshmentItem(deleteTarget.slotKey);
      } else if (deleteTarget.type === 'force_guide') {
        await galleryApi.deleteForceGuideAsset(deleteTarget.slotKey);
      }
      showNotice('success', `"${deleteTarget.label}" deleted.`);
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      showNotice('error', err.response?.data?.message || err.message);
    } finally {
      setDeleting(false);
    }
  };

  // ── Filtered Lists ────────────────────────────────────────────────────────
  const q = search.trim().toLowerCase();
  const filteredGlimpses = glimpses.filter(
    (g) => !q || g.title?.toLowerCase().includes(q)
  );
  const filteredCamps = camps.filter(
    (c) =>
      !q ||
      c.title?.toLowerCase().includes(q) ||
      c.subtitle?.toLowerCase().includes(q)
  );
  const filteredReviews = reviews.filter((r) => {
    const matchStatus = reviewStatusFilter === 'all' || r.status === reviewStatusFilter;
    const matchQuery =
      !q ||
      r.name?.toLowerCase().includes(q) ||
      r.rank?.toLowerCase().includes(q) ||
      r.unit?.toLowerCase().includes(q) ||
      r.comment?.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  if (loading) return <Loader text="Loading Gallery & Public Showcase…" />;

  return (
    <div className="gallery-admin-page">
      {banner && (
        <div className={`gallery-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)}>✕</button>
        </div>
      )}

      {/* Header */}
      <div className="gallery-header-card">
        <div>
          <h1 className="gallery-title">Gallery &amp; Public Showcase</h1>
          <p className="gallery-subtitle">
            Manage Landing Page content, Cadet Field Guide, and Force Guide (NCC &amp; Army structure, ranks, and leadership) on Cloudflare R2.
          </p>
        </div>
        <div className="gallery-stats-row">
          <span className="gallery-stat-pill">Glimpses: <strong>{glimpses.filter((g) => g.isVisible).length}</strong></span>
          <span className="gallery-stat-pill">Camps: <strong>{camps.filter((c) => c.isVisible).length}</strong></span>
          <span className="gallery-stat-pill">Force Guide: <strong>{forceAssets.length} / 4</strong></span>
          <span className={`gallery-stat-pill${featuredCount >= maxFeatured ? ' pill-warn' : ''}`}>
            Featured Reviews: <strong>{featuredCount} / {maxFeatured}</strong>
          </span>
        </div>
      </div>

      {/* 3-Group Scalable Tabs */}
      {(() => {
        const activeGroupObj = TAB_GROUPS.find((g) => g.tabs.includes(activeTab)) || TAB_GROUPS[0];
        const subTabMeta = {
          glimpses: `Glimpses (${glimpses.length})`,
          refreshment: `Refreshment (${refreshmentItems.length} / 3)`,
          camps: `Camps (${camps.length})`,
          reviews: `Reviews (${reviews.length})`,
          dress: `Dress Guide (${dressItems.length} / 6)`,
          videos: `Videos (${videos.length})`,
          fg_ncc: `NCC (${forceAssets.filter((a) => a.slotKey.startsWith('ncc_')).length} / 2)`,
          fg_army: `Army (${forceAssets.filter((a) => a.slotKey.startsWith('army_')).length} / 2)`,
        };
        return (
          <div className="gallery-nav-stack">
            <div className="gallery-tabs-bar" role="tablist" aria-label="Gallery sections">
              {TAB_GROUPS.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  role="tab"
                  aria-selected={activeGroupObj.key === group.key}
                  className={`gallery-tab-btn${activeGroupObj.key === group.key ? ' active' : ''}`}
                  onClick={() => { setActiveTab(group.defaultTab); setSearch(''); }}
                >
                  {group.label}
                </button>
              ))}
            </div>
            <div className="gallery-subtabs-bar" role="tablist" aria-label={`${activeGroupObj.label} sections`}>
              {activeGroupObj.tabs.map((tabKey) => (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tabKey}
                  className={`gallery-subtab-btn${activeTab === tabKey ? ' active' : ''}`}
                  onClick={() => { setActiveTab(tabKey); setSearch(''); }}
                >
                  {subTabMeta[tabKey]}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* ── TAB 1: GLIMPSES GALLERY ── */}
      {activeTab === 'glimpses' && (
        <div>
          <div className="gallery-toolbar">
            <input
              type="text"
              className="gallery-search-input"
              placeholder="🔍 Search captions…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setGlimpseForm({ title: '', file: null });
                setShowAddGlimpse(true);
              }}
            >
              + Upload Photo
            </button>
          </div>

          {filteredGlimpses.length === 0 ? (
            <div className="gallery-empty">No glimpse photos found.</div>
          ) : (
            <div className="glimpse-admin-grid">
              {filteredGlimpses.map((item, idx) => (
                <div key={item._id} className={`glimpse-admin-card${!item.isVisible ? ' is-hidden' : ''}`}>
                  <div className="glimpse-admin-img-wrap">
                    <img src={item.fileUrl} alt={item.title} loading="lazy" />
                    <span className="glimpse-order-badge">#{idx + 1}</span>
                    <span className={`glimpse-status-pill ${item.isVisible ? 'live' : 'hidden'}`}>
                      {item.isVisible ? '● Live' : '○ Hidden'}
                    </span>
                  </div>
                  <div className="glimpse-admin-body">
                    <div className="glimpse-admin-title" title={item.title}>{item.title}</div>
                    <div className="glimpse-admin-actions">
                      <button
                        type="button"
                        className="g-icon-btn"
                        disabled={idx === 0}
                        title="Move left"
                        onClick={() => handleReorderGlimpse(item._id, 'prev')}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        className="g-icon-btn"
                        disabled={idx === filteredGlimpses.length - 1}
                        title="Move right"
                        onClick={() => handleReorderGlimpse(item._id, 'next')}
                      >
                        →
                      </button>
                      <button
                        type="button"
                        className="g-icon-btn"
                        title={item.isVisible ? 'Hide from Landing Page' : 'Show on Landing Page'}
                        onClick={() => handleToggleGlimpse(item)}
                      >
                        {item.isVisible ? '👁' : '🚫'}
                      </button>
                      <button
                        type="button"
                        className="g-icon-btn"
                        title="Edit Caption"
                        onClick={() => {
                          setEditGlimpse(item);
                          setEditGlimpseTitle(item.title);
                        }}
                      >
                        ✏️
                      </button>
                      <label className="g-icon-btn" title="Replace Photo" style={{ cursor: 'pointer' }}>
                        🔄
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            handleReplaceGlimpseImage(item, f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        className="g-icon-btn"
                        title="Delete Photo"
                        onClick={() => setDeleteTarget({ type: 'glimpse', id: item._id, label: item.title })}
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: CAMPS & ADVENTURE ── */}
      {activeTab === 'camps' && (
        <div>
          <div className="gallery-toolbar">
            <input
              type="text"
              className="gallery-search-input"
              placeholder="🔍 Search camps…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="button" className="btn btn-primary" onClick={openAddCamp}>
              + Add Camp
            </button>
          </div>

          <div className="camp-admin-grid">
            {filteredCamps.map((camp) => (
              <div key={camp._id} className={`camp-admin-card${!camp.isVisible ? ' is-hidden' : ''}`}>
                <div className="camp-admin-cover">
                  <img src={camp.coverUrl} alt={camp.title} loading="lazy" />
                </div>
                <div className="camp-admin-body">
                  <div className="camp-admin-head">
                    <h3>{camp.title}</h3>
                    <span className={`glimpse-status-pill ${camp.isVisible ? 'live' : 'hidden'}`}>
                      {camp.isVisible ? '● Live' : '○ Hidden'}
                    </span>
                  </div>
                  <p className="camp-admin-sub">{camp.subtitle}</p>
                  <div className="camp-admin-meta">
                    <span>Gallery: <strong>{camp.gallery?.length || 0}</strong> photo(s)</span>
                    <span>IG: {camp.socialLinks?.instagram ? 'Linked' : 'Not set'}</span>
                    <span>X: {camp.socialLinks?.twitter ? 'Linked' : 'Not set'}</span>
                  </div>
                  <div className="camp-admin-actions">
                    <button
                      type="button"
                      className="g-icon-btn"
                      title="Edit camp"
                      aria-label={`Edit ${camp.title}`}
                      onClick={() => openEditCamp(camp)}
                    >
                      ✏️
                    </button>
                    <button
                      type="button"
                      className="g-icon-btn"
                      title={camp.isVisible ? 'Hide camp' : 'Show camp'}
                      onClick={() => handleToggleCamp(camp)}
                    >
                      {camp.isVisible ? '👁' : '🚫'}
                    </button>
                    <button
                      type="button"
                      className="g-icon-btn"
                      title="Delete camp"
                      onClick={() => setDeleteTarget({ type: 'camp', id: camp._id, label: camp.title })}
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: CADET REVIEWS (Cdt | Unit | Review | Status | Action) ── */}
      {activeTab === 'reviews' && (
        <div>
          <div className="gallery-toolbar">
            <div className="review-filter-pills">
              {[
                { key: 'all', label: `All (${reviews.length})` },
                { key: 'featured', label: `Featured (${featuredCount}/${maxFeatured})` },
                { key: 'pending', label: `Pending (${reviews.filter((r) => r.status === 'pending').length})` },
                { key: 'hidden', label: `Hidden (${reviews.filter((r) => r.status === 'hidden').length})` },
              ].map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className={`review-pill${reviewStatusFilter === p.key ? ' active' : ''}`}
                  onClick={() => setReviewStatusFilter(p.key)}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="review-toolbar-right">
              <input
                type="text"
                className="gallery-search-input"
                placeholder="🔍 Search cadet or review…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddReview(true)}
              >
                + Add Review
              </button>
            </div>
          </div>

          <div className="review-table-wrap">
            <table className="review-table">
              <thead>
                <tr>
                  <th>Cdt</th>
                  <th>Unit</th>
                  <th>Review</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredReviews.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div className="rev-cdt-name">{r.name}</div>
                      <div className="rev-cdt-sub">{r.rank}{r.year ? ` • ${r.year}` : ''}</div>
                      {r.achievement && (
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#15803d', marginTop: 2 }}>
                          {r.achievement}
                        </div>
                      )}
                    </td>
                    <td className="rev-unit-cell">{r.unit}</td>
                    <td className="rev-comment-cell">
                      <div className="rev-comment-clamp" title={r.comment}>
                        {r.comment}
                      </div>
                    </td>
                    <td>
                      <span className={`rev-status-badge ${r.status}`}>
                        {r.status === 'featured' ? '★ Featured' : r.status === 'pending' ? '● Pending' : '○ Hidden'}
                      </span>
                    </td>
                    <td>
                      <div className="rev-action-cell">
                        <button
                          type="button"
                          className={`rev-feature-btn${r.status === 'featured' ? ' unfeature' : ''}`}
                          onClick={() => handleToggleFeatureReview(r)}
                        >
                          {r.status === 'featured' ? 'Unfeature' : '★ Feature'}
                        </button>
                        <button
                          type="button"
                          className="g-icon-btn"
                          title="Remove review"
                          onClick={() => setDeleteTarget({ type: 'review', id: r._id, label: r.name })}
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {filteredReviews.length === 0 && (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                      No cadet reviews match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 4: TRAINING VIDEOS (CADET FIELD GUIDE, MAX 8 PER CATEGORY) ── */}
      {activeTab === 'videos' && (() => {
        const countsByCat = TRAINING_VIDEO_CATEGORIES.reduce((acc, cat) => {
          acc[cat] = videos.filter((v) => v.category === cat).length;
          return acc;
        }, {});
        const filteredVideos =
          videoCatFilter === 'All'
            ? videos
            : videos.filter((v) => v.category === videoCatFilter);

        return (
          <div>
            <div className="gallery-toolbar" style={{ flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <label htmlFor="admin-video-filter" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>
                  Category:
                </label>
                <select
                  id="admin-video-filter"
                  className="form-input"
                  style={{ width: 'auto', minWidth: '170px', padding: '7px 12px' }}
                  value={videoCatFilter}
                  onChange={(e) => setVideoCatFilter(e.target.value)}
                >
                  <option value="All">All ({videos.length} / {TRAINING_VIDEO_CATEGORIES.length * MAX_VIDEOS_PER_CATEGORY})</option>
                  {TRAINING_VIDEO_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat} ({countsByCat[cat]} / {MAX_VIDEOS_PER_CATEGORY})
                    </option>
                  ))}
                </select>
                <span style={{ fontSize: '0.82rem', color: '#64748b' }}>
                  Shown in Cadet Portal → Field Guide → Videos (max 8 per category)
                </span>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openAddVideoModal(videoCatFilter)}
                disabled={videoCatFilter !== 'All' && countsByCat[videoCatFilter] >= MAX_VIDEOS_PER_CATEGORY}
              >
                + Add YouTube Link
              </button>
            </div>

            {filteredVideos.length === 0 ? (
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '28px',
                  textAlign: 'center',
                  color: '#64748b',
                }}
              >
                No verified YouTube videos added{videoCatFilter !== 'All' ? ` for ${videoCatFilter}` : ''} yet. Click <strong>+ Add YouTube Link</strong> to attach one (max 8 per category).
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
                  gap: '16px',
                }}
              >
                {filteredVideos.map((v) => (
                  <div
                    key={v._id}
                    style={{
                      background: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '10px',
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '16 / 9', background: '#0f172a' }}>
                      <img
                        src={`https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`}
                        alt={v.category}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    </div>
                    <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                        <strong style={{ color: '#1a237e', fontSize: '0.96rem' }}>{v.category}</strong>
                        <a
                          href={v.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1a237e', textDecoration: 'none' }}
                        >
                          Open →
                        </a>
                      </div>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ flex: 1, padding: '6px 10px', fontSize: '0.8rem' }}
                          onClick={() => openEditVideoModal(v)}
                        >
                          Replace URL
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '6px 10px', fontSize: '0.8rem', color: '#dc2626', borderColor: '#fecaca' }}
                          onClick={() =>
                            setDeleteTarget({
                              type: 'video',
                              id: v._id,
                              label: `${v.category} video (${v.videoId})`,
                            })
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* ── MODAL: Add / Replace Training Video ── */}
      <Modal
        isOpen={showVideoModal}
        onClose={() => setShowVideoModal(false)}
        title={editingVideo ? `Replace ${editingVideo.category} Video` : 'Add Verified YouTube Video'}
      >
        <form onSubmit={handleSaveVideo} className="gallery-modal-form">
          <div className="form-group">
            <label className="form-label">Category (Max 8 per category) *</label>
            <select
              className="form-input"
              required
              value={videoForm.category}
              onChange={(e) => setVideoForm((p) => ({ ...p, category: e.target.value }))}
            >
              {TRAINING_VIDEO_CATEGORIES.map((cat) => {
                const count = videos.filter((v) => v.category === cat).length;
                const isFull = count >= MAX_VIDEOS_PER_CATEGORY && (!editingVideo || editingVideo.category !== cat);
                return (
                  <option key={cat} value={cat} disabled={isFull}>
                    {cat} ({count} / {MAX_VIDEOS_PER_CATEGORY}){isFull ? ' — Full' : ''}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Verified YouTube URL *</label>
            <input
              type="url"
              className="form-input"
              required
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              value={videoForm.url}
              onChange={(e) => setVideoForm((p) => ({ ...p, url: e.target.value }))}
            />
          </div>
          <div className="gallery-modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setShowVideoModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingVideo}>
              {savingVideo ? 'Saving…' : editingVideo ? 'Replace Video' : 'Add Video'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL: Upload Glimpse Photo ── */}
      <Modal
        isOpen={showAddGlimpse}
        onClose={() => setShowAddGlimpse(false)}
        title="Upload Glimpse Photo"
      >
        <form onSubmit={handleAddGlimpse} className="gallery-modal-form">
          <div className="form-group">
            <label className="form-label">Short Caption / Event Date *</label>
            <input
              type="text"
              className="form-input"
              required
              maxLength={100}
              placeholder="e.g. Republic Day Parade (26 Jan 2026)"
              value={glimpseForm.title}
              onChange={(e) => setGlimpseForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Image File (JPG / PNG / WebP — auto-compressed) *</label>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              onChange={(e) => setGlimpseForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
            />
          </div>
          <div className="gallery-modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setShowAddGlimpse(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={uploading}>
              {uploading ? 'Compressing & Uploading…' : 'Upload to Gallery'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL: Edit Glimpse Caption ── */}
      <Modal
        isOpen={Boolean(editGlimpse)}
        onClose={() => setEditGlimpse(null)}
        title="Edit Glimpse Caption"
      >
        <form onSubmit={handleSaveGlimpseTitle} className="gallery-modal-form">
          <div className="form-group">
            <label className="form-label">Caption *</label>
            <input
              type="text"
              className="form-input"
              required
              maxLength={100}
              value={editGlimpseTitle}
              onChange={(e) => setEditGlimpseTitle(e.target.value)}
            />
          </div>
          <div className="gallery-modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setEditGlimpse(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Caption</button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL: Add / Edit Camp Card & Social Links ── */}
      <Modal
        isOpen={showCampModal}
        onClose={() => setShowCampModal(false)}
        title={editingCamp ? `Edit Camp: ${editingCamp.title}` : 'Add Camp & Adventure Card'}
      >
        <form onSubmit={handleSaveCamp} className="gallery-modal-form">
          <div className="form-group">
            <label className="form-label">Camp Title *</label>
            <input
              type="text"
              className="form-input"
              required
              value={campForm.title}
              onChange={(e) => setCampForm((p) => ({ ...p, title: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Subtitle / Location</label>
            <input
              type="text"
              className="form-input"
              value={campForm.subtitle}
              onChange={(e) => setCampForm((p) => ({ ...p, subtitle: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label">Description</label>
              <span className="rev-char-counter">
                {campForm.desc.length} / {MAX_CAMP_DESC_CHARS}
              </span>
            </div>
            <textarea
              className="form-input"
              rows={5}
              maxLength={MAX_CAMP_DESC_CHARS}
              placeholder="Write camp overview, training purpose, and key benefits (line breaks are preserved)…"
              value={campForm.desc}
              onChange={(e) => setCampForm((p) => ({ ...p, desc: e.target.value }))}
            />
          </div>
          <div className="gallery-form-2col">
            <div className="form-group">
              <label className="form-label">Instagram Link (View More)</label>
              <input
                type="url"
                className="form-input"
                placeholder="https://instagram.com/..."
                value={campForm.instagram}
                onChange={(e) => setCampForm((p) => ({ ...p, instagram: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">X / Twitter Link (View More)</label>
              <input
                type="url"
                className="form-input"
                placeholder="https://x.com/..."
                value={campForm.twitter}
                onChange={(e) => setCampForm((p) => ({ ...p, twitter: e.target.value }))}
              />
            </div>
          </div>
          <div className="camp-extra-gallery">
            <div className="camp-extra-head">
              <span className="form-label" style={{ margin: 0 }}>
                {editingCamp ? 'Card Cover Photo' : 'Card Cover Photo *'}
              </span>
              <label
                className="btn btn-outline"
                style={{
                  fontSize: '0.75rem',
                  padding: '4px 10px',
                  cursor: uploading || savingCamp ? 'not-allowed' : 'pointer',
                  opacity: uploading || savingCamp ? 0.6 : 1,
                }}
              >
                {uploading && editingCamp
                  ? 'Uploading…'
                  : editingCamp
                  ? 'Replace Cover'
                  : coverPreviewUrl
                  ? 'Change Cover'
                  : 'Choose Cover'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  disabled={uploading || savingCamp}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (!f) return;
                    if (editingCamp) {
                      handleReplaceCampCoverImmediate(editingCamp, f);
                    } else {
                      setCampForm((p) => ({ ...p, coverFile: f }));
                    }
                  }}
                />
              </label>
            </div>
            <div className="camp-cover-row">
              {editingCamp ? (
                editingCamp.coverUrl ? (
                  <div className="camp-cover-thumb">
                    <img src={editingCamp.coverUrl} alt={editingCamp.title || 'Camp cover'} />
                  </div>
                ) : (
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No cover photo uploaded.</span>
                )
              ) : coverPreviewUrl ? (
                <div className="camp-cover-thumb">
                  <img src={coverPreviewUrl} alt="Selected camp cover preview" />
                </div>
              ) : (
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>No cover selected yet.</span>
              )}
              <span style={{ fontSize: '0.76rem', color: '#64748b', lineHeight: 1.35 }}>
                {editingCamp
                  ? 'Updates immediately on the camp card & synced popup slot.'
                  : 'Uploaded when you click Save Camp Card.'}
              </span>
            </div>
          </div>

          {editingCamp && (
            <div className="camp-extra-gallery">
              <div className="camp-extra-head">
                <span className="form-label" style={{ margin: 0 }}>Popup Gallery Photos ({editingCamp.gallery?.length || 0})</span>
                <label
                  className="btn btn-outline"
                  style={{
                    fontSize: '0.75rem',
                    padding: '4px 10px',
                    cursor: uploading || savingCamp ? 'not-allowed' : 'pointer',
                    opacity: uploading || savingCamp ? 0.6 : 1,
                  }}
                >
                  {uploading ? 'Busy…' : '+ Add Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: 'none' }}
                    disabled={uploading || savingCamp}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      handleAddExtraCampPhoto(editingCamp, f);
                    }}
                  />
                </label>
              </div>
              <div className="camp-extra-strip">
                {(editingCamp.gallery || []).map((g, i) => (
                  <div key={g.r2Key || g.fileUrl || i} className="camp-extra-thumb">
                    <img src={g.fileUrl} alt={`Camp ${i + 1}`} />
                    <button
                      type="button"
                      title="Remove photo"
                      disabled={uploading || savingCamp}
                      onClick={() => handleRemoveExtraCampPhoto(editingCamp, g)}
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="gallery-modal-footer">
            <button type="button" className="btn btn-outline" disabled={savingCamp || uploading} onClick={() => setShowCampModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingCamp || uploading}>
              {savingCamp ? 'Saving…' : 'Save Camp Card'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL: Add Cadet Review (250-char limit) ── */}
      <Modal
        isOpen={showAddReview}
        onClose={() => setShowAddReview(false)}
        title="Add Cadet Experience / Review"
      >
        <form onSubmit={handleAddReview} className="gallery-modal-form">
          <div className="gallery-form-2col">
            <div className="form-group">
              <label className="form-label">Cadet Name *</label>
              <input
                type="text"
                className="form-input"
                required
                value={reviewForm.name}
                onChange={(e) => setReviewForm((p) => ({ ...p, name: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Rank</label>
              <input
                type="text"
                className="form-input"
                value={reviewForm.rank}
                onChange={(e) => setReviewForm((p) => ({ ...p, rank: e.target.value }))}
              />
            </div>
          </div>
          <div className="gallery-form-2col">
            <div className="form-group">
              <label className="form-label">Unit</label>
              <select
                className="form-input"
                value={reviewForm.unit}
                onChange={(e) => setReviewForm((p) => ({ ...p, unit: e.target.value }))}
              >
                <option value="3 Assam Bn NCC (SD)">3 Assam Bn NCC (SD)</option>
                <option value="62 Assam Bn NCC (SW)">62 Assam Bn NCC (SW)</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Batch / Year</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. 2025-26"
                value={reviewForm.year}
                onChange={(e) => setReviewForm((p) => ({ ...p, year: e.target.value }))}
              />
            </div>
          </div>
          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <label className="form-label">Review Content *</label>
              <span className="rev-char-counter">
                {reviewForm.comment.length} / {MAX_REVIEW_CHARS}
              </span>
            </div>
            <textarea
              className="form-input"
              required
              rows={3}
              maxLength={MAX_REVIEW_CHARS}
              placeholder="Write concise cadet experience (max 250 characters)…"
              value={reviewForm.comment}
              onChange={(e) => setReviewForm((p) => ({ ...p, comment: e.target.value }))}
            />
          </div>
          <div className="gallery-modal-footer">
            <button type="button" className="btn btn-outline" onClick={() => setShowAddReview(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingReview}>
              {savingReview ? 'Saving…' : 'Save Review'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ── TAB 5: DRESS GUIDE (SD-Dress / SW-Dress Sub-Tabs) ── */}
      {activeTab === 'dress' && (() => {
        const slotMap = new Map(dressItems.map((item) => [`${item.wing}-${item.dressType}`, item]));
        return (
          <div className="dg-admin-wrap">
            <div className="dg-subtabs" role="tablist" aria-label="Dress guide wing">
              <button
                type="button"
                role="tab"
                aria-selected={dressWingTab === 'SD'}
                className={`dg-subtab-btn${dressWingTab === 'SD' ? ' active' : ''}`}
                onClick={() => setDressWingTab('SD')}
              >
                SD-Dress
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dressWingTab === 'SW'}
                className={`dg-subtab-btn${dressWingTab === 'SW' ? ' active' : ''}`}
                onClick={() => setDressWingTab('SW')}
              >
                SW-Dress
              </button>
            </div>

            <div className="dg-slots-grid">
              {DRESS_GUIDE_SLOTS.map((slot) => {
                const key = `${dressWingTab}-${slot.key}`;
                const item = slotMap.get(key);
                const isUploading = uploadingDressKey === key;
                return (
                  <div key={key} className="dg-slot-card">
                    <div className="dg-slot-head">
                      <strong>{slot.label}</strong>
                      <span className={`dg-slot-status ${item ? 'ready' : ''}`}>
                        {item ? 'Uploaded' : 'Empty'}
                      </span>
                    </div>

                    <div className="dg-slot-preview">
                      {item ? (
                        <button
                          type="button"
                          className="dg-slot-img-btn"
                          onClick={() => setPreviewDress({ ...item, label: `${dressWingTab} ${slot.label}` })}
                          title="Click to preview full image"
                        >
                          <img src={item.fileUrl} alt={`${dressWingTab} ${slot.label}`} loading="lazy" />
                        </button>
                      ) : (
                        <div className="dg-slot-empty">No poster uploaded yet</div>
                      )}
                    </div>

                    <div className="dg-slot-actions">
                      <label className={`dg-upload-label${isUploading ? ' disabled' : ''}`}>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          hidden
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) handleDressUpload(dressWingTab, slot.key, file);
                          }}
                        />
                        {isUploading ? 'Uploading…' : item ? 'Replace' : 'Upload Poster'}
                      </label>
                      {item && (
                        <button
                          type="button"
                          className="dg-remove-btn"
                          disabled={isUploading}
                          onClick={() =>
                            setDeleteTarget({
                              type: 'dress',
                              wing: dressWingTab,
                              dressType: slot.key,
                              label: `${dressWingTab} ${slot.label} poster`,
                            })
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── TAB 6: REFRESHMENT SHOWCASE (3 Fixed Landing Page Slots) ── */}
      {activeTab === 'refreshment' && (() => {
        const slotMap = new Map(refreshmentItems.map((item) => [item.slotKey, item]));
        return (
          <div className="dg-admin-wrap">
            <p style={{ margin: '0 0 12px', fontSize: '0.86rem', color: '#475569' }}>
              Manage the 3 photos shown in the Landing Page <strong>Post-Parade Refreshment &amp; Camaraderie</strong> section (compressed &amp; stored on Cloudflare R2; default photos show until replaced).
            </p>
            <div className="dg-slots-grid">
              {REFRESHMENT_SLOTS.map((slot) => {
                const item = slotMap.get(slot.key);
                const isUploading = uploadingRefreshmentKey === slot.key;
                return (
                  <div key={slot.key} className="dg-slot-card">
                    <div className="dg-slot-head">
                      <strong>{slot.label}</strong>
                      <span className={`dg-slot-status ${item ? 'ready' : ''}`}>
                        {item ? 'Uploaded' : 'Default'}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b', lineHeight: 1.4 }}>
                      {slot.desc}
                    </p>

                    <div className="dg-slot-preview">
                      {item ? (
                        <button
                          type="button"
                          className="dg-slot-img-btn"
                          onClick={() => setPreviewDress({ ...item, label: slot.label })}
                          title="Click to preview full image"
                        >
                          <img src={item.fileUrl} alt={slot.label} loading="lazy" />
                        </button>
                      ) : (
                        <div className="dg-slot-empty">Using default local photo</div>
                      )}
                    </div>

                    <div className="dg-slot-actions">
                      <label className={`dg-upload-label${isUploading ? ' disabled' : ''}`}>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          hidden
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) handleRefreshmentUpload(slot.key, slot.label, file);
                          }}
                        />
                        {isUploading ? 'Uploading…' : item ? 'Replace' : 'Upload Photo'}
                      </label>
                      {item && (
                        <button
                          type="button"
                          className="dg-remove-btn"
                          disabled={isUploading}
                          onClick={() =>
                            setDeleteTarget({
                              type: 'refreshment',
                              slotKey: slot.key,
                              label: `${slot.label} photo`,
                            })
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── FORCE GUIDE: NCC & ARMY (Posters/PDFs + Shared & Unit HQ Leadership) ── */}
      {(activeTab === 'fg_ncc' || activeTab === 'fg_army') && (() => {
        const isNcc = activeTab === 'fg_ncc';
        const slots = isNcc ? FORCE_GUIDE_NCC_SLOTS : FORCE_GUIDE_ARMY_SLOTS;
        const assetMap = new Map(forceAssets.map((a) => [a.slotKey, a]));

        const updateShared = (field, value) => {
          setForceLeadership((prev) => ({
            ...prev,
            shared: { ...prev.shared, [field]: value },
          }));
        };

        const updateUnitStaff = (unitCode, field, value) => {
          setForceLeadership((prev) => ({
            ...prev,
            units: {
              ...prev.units,
              [unitCode]: { ...prev.units[unitCode], [field]: value },
            },
          }));
        };

        return (
          <div className="dg-admin-wrap">
            <div className="fg-assets-list">
              {slots.map((slot) => {
                const item = assetMap.get(slot.key);
                const isUploading = uploadingForceKey === slot.key;
                const isPdf = item?.fileType === 'pdf';
                return (
                  <div key={slot.key} className="fg-upload-row">
                    <div className="fg-upload-left">
                      {item ? (
                        isPdf ? (
                          <button
                            type="button"
                            className="fg-icon-box pdf"
                            title="Preview PDF"
                            onClick={() => setPreviewDress({ ...item, label: slot.label, isForceGuide: true })}
                          >
                            PDF
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="fg-icon-box img"
                            title="Open poster at original size"
                            onClick={() => setPreviewDress({ ...item, label: slot.label, isForceGuide: true })}
                          >
                            <img src={item.fileUrl} alt={slot.label} loading="lazy" />
                          </button>
                        )
                      ) : (
                        <div className="fg-icon-box empty" aria-hidden="true">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                            <polyline points="17 8 12 3 7 8" />
                            <line x1="12" y1="3" x2="12" y2="15" />
                          </svg>
                        </div>
                      )}
                      <div className="fg-upload-meta">
                        <strong>{slot.label}</strong>
                        <span>
                          {item
                            ? item.fileName || (isPdf ? `${slot.label}.pdf` : `${slot.label} poster`)
                            : 'Image or PDF (max 2 MB)'}
                        </span>
                      </div>
                    </div>

                    <div className="fg-upload-actions">
                      {item && (
                        <button
                          type="button"
                          className="fg-btn-ghost"
                          onClick={() => setPreviewDress({ ...item, label: slot.label, isForceGuide: true })}
                        >
                          View
                        </button>
                      )}
                      <label className={`fg-btn-primary${isUploading ? ' disabled' : ''}`}>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          hidden
                          disabled={isUploading}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (file) handleForceGuideUpload(slot.key, slot.label, file);
                          }}
                        />
                        {isUploading ? 'Uploading…' : item ? 'Replace' : 'Upload'}
                      </label>
                      {item && (
                        <button
                          type="button"
                          className="dg-remove-btn"
                          disabled={isUploading}
                          onClick={() =>
                            setDeleteTarget({
                              type: 'force_guide',
                              slotKey: slot.key,
                              label: slot.label,
                            })
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <form className="fg-leadership-card" onSubmit={handleSaveForceLeadership}>
              <div className="fg-leadership-head">
                <h3>{isNcc ? 'NCC Leader' : 'Army Leader'}</h3>
                <button type="submit" className="btn btn-primary" disabled={savingLeadership}>
                  {savingLeadership ? 'Saving…' : 'Save'}
                </button>
              </div>

              {isNcc ? (
                <>
                  <div className="fg-fields-grid">
                    <div className="form-group">
                      <label className="form-label">DG NCC (New Delhi)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.shared.dgNcc}
                        onChange={(e) => updateShared('dgNcc', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">ADG (NER Directorate)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.shared.adgNer}
                        onChange={(e) => updateShared('adgNer', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Group Commander (Silchar)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.shared.groupCommander}
                        onChange={(e) => updateShared('groupCommander', e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fg-unit-rule">
                    <span>Unit Staff</span>
                  </div>

                  <div className="fg-fields-grid">
                    <div className="form-group">
                      <label className="form-label">Commanding Officer (CO)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.units[currentUnit].co}
                        onChange={(e) => updateUnitStaff(currentUnit, 'co', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Administrative Officer (AO)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.units[currentUnit].ao}
                        onChange={(e) => updateUnitStaff(currentUnit, 'ao', e.target.value)}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label">Subedar Major (SM)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Rank & Name"
                        value={forceLeadership.units[currentUnit].sm}
                        onChange={(e) => updateUnitStaff(currentUnit, 'sm', e.target.value)}
                      />
                    </div>
                    {currentUnit === '3AB' && (
                      <div className="form-group">
                        <label className="form-label">Training JCO (Trg. JCO)</label>
                        <input
                          type="text"
                          className="form-input"
                          maxLength={120}
                          placeholder="Rank & Name"
                          value={forceLeadership.units['3AB'].trgJco}
                          onChange={(e) => updateUnitStaff('3AB', 'trgJco', e.target.value)}
                        />
                      </div>
                    )}
                    <div className="form-group">
                      <label className="form-label">Training GCI (Trg. GCI)</label>
                      <input
                        type="text"
                        className="form-input"
                        maxLength={120}
                        placeholder="Name"
                        value={forceLeadership.units[currentUnit].trgGci}
                        onChange={(e) => updateUnitStaff(currentUnit, 'trgGci', e.target.value)}
                      />
                    </div>
                  </div>
                </>
              ) : (
                <div className="fg-fields-grid">
                  <div className="form-group">
                    <label className="form-label">Defence Minister</label>
                    <input
                      type="text"
                      className="form-input"
                      maxLength={120}
                      placeholder="Full Name"
                      value={forceLeadership.shared.defenceMinister}
                      onChange={(e) => updateShared('defenceMinister', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Chief of Defence Staff (CDS)</label>
                    <input
                      type="text"
                      className="form-input"
                      maxLength={120}
                      placeholder="Rank & Name"
                      value={forceLeadership.shared.cds}
                      onChange={(e) => updateShared('cds', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Chief of the Army Staff (COAS)</label>
                    <input
                      type="text"
                      className="form-input"
                      maxLength={120}
                      placeholder="Rank & Name"
                      value={forceLeadership.shared.coas}
                      onChange={(e) => updateShared('coas', e.target.value)}
                    />
                  </div>
                </div>
              )}
            </form>
          </div>
        );
      })()}

      {/* ── MODAL: Dress Poster / Force Guide Full Preview ── */}
      <Modal
        isOpen={Boolean(previewDress)}
        onClose={() => setPreviewDress(null)}
        title={previewDress?.label || 'Preview'}
      >
        {previewDress && (
          <div style={{ textAlign: 'center' }}>
            {previewDress.fileType === 'pdf' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'center' }}>
                <iframe
                  src={previewDress.fileUrl}
                  title={previewDress.label}
                  style={{ width: '100%', height: '65vh', border: '1px solid #e2e8f0', borderRadius: '8px' }}
                />
                <a
                  href={previewDress.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline"
                >
                  Open Full PDF →
                </a>
              </div>
            ) : previewDress.isForceGuide ? (
              <div className="fg-preview-scroll">
                <img
                  src={previewDress.fileUrl}
                  alt={previewDress.label}
                  className="fg-preview-full-img"
                />
                <div style={{ marginTop: '10px' }}>
                  <a
                    href={previewDress.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-outline"
                  >
                    Open Original Size →
                  </a>
                </div>
              </div>
            ) : (
              <img
                src={previewDress.fileUrl}
                alt={previewDress.label}
                style={{ maxWidth: '100%', maxHeight: '72vh', borderRadius: '8px', border: '1px solid #e2e8f0' }}
              />
            )}
          </div>
        )}
      </Modal>

      {/* ── MODAL: Shared Confirm Delete ── */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm Delete"
      >
        <p style={{ fontSize: '0.9rem', color: '#334155', lineHeight: 1.5, margin: '0 0 16px' }}>
          Are you sure you want to permanently remove <strong>{deleteTarget?.label}</strong>?
          {deleteTarget?.type !== 'review' && ' Associated image(s) will also be deleted from Cloudflare R2.'}
        </p>
        <div className="gallery-modal-footer">
          <button type="button" className="btn btn-outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="btn-delete-confirm" onClick={handleConfirmDelete} disabled={deleting}>
            {deleting ? 'Removing…' : 'Confirm Remove'}
          </button>
        </div>
      </Modal>
    </div>
  );
}
