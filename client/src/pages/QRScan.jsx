import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useI18n } from '../i18n'
import { useToast } from '../context/ToastContext'
import { EmptyState } from '../components/UiState'
import api from '../api'

function parseAssetId(raw) {
  const value = String(raw || '').trim()
  if (!value) return ''

  const assetUrlMatch = value.match(/\/assets\/([A-Za-z0-9-]+)/)
  if (assetUrlMatch) return assetUrlMatch[1]
  if (/^\d+$/.test(value)) return value
  return ''
}

export default function QRScan() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const { showToast } = useToast()
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const detectorRef = useRef(null)
  const scanTimerRef = useRef(null)
  const [code, setCode] = useState('')
  const [asset, setAsset] = useState(null)
  const [loading, setLoading] = useState(false)
  const [cameraState, setCameraState] = useState('idle')

  useEffect(() => () => stopCamera(), [])

  async function resolveCode(rawCode = code) {
    const value = String(rawCode || '').trim()
    if (!value) return

    setLoading(true)
    setAsset(null)
    try {
      const assetId = parseAssetId(value)
      if (assetId) {
        setAsset(await api.getAsset(assetId))
        return
      }

      const res = await api.getAssets({ search: value, limit: 2 })
      const matches = res.data || res || []
      if (matches.length === 1) {
        setAsset(matches[0])
      } else if (matches.length > 1) {
        showToast(t('qr.multipleMatches'), 'warning')
      } else {
        showToast(t('qr.noMatch'), 'error')
      }
    } catch (err) {
      showToast(err.message || t('qr.resolveError'), 'error')
    } finally {
      setLoading(false)
    }
  }

  async function startCamera() {
    if (!('BarcodeDetector' in window)) {
      setCameraState('unsupported')
      return
    }

    try {
      setCameraState('starting')
      detectorRef.current = new BarcodeDetector({ formats: ['qr_code'] })
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setCameraState('scanning')
      scanTimerRef.current = window.setInterval(scanFrame, 500)
    } catch (err) {
      setCameraState('blocked')
      showToast(err.message || t('qr.cameraError'), 'error')
    }
  }

  function stopCamera() {
    if (scanTimerRef.current) window.clearInterval(scanTimerRef.current)
    scanTimerRef.current = null
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    setCameraState('idle')
  }

  async function scanFrame() {
    if (!videoRef.current || !detectorRef.current) return
    const barcodes = await detectorRef.current.detect(videoRef.current).catch(() => [])
    const rawValue = barcodes[0]?.rawValue
    if (!rawValue) return

    setCode(rawValue)
    stopCamera()
    resolveCode(rawValue)
  }

  const assetId = asset?.id

  return (
    <div>
      <div className="page-header">
        <div className="page-header-actions">
          <div>
            <h1>{t('qr.title')}</h1>
            <p>{t('qr.subtitle')}</p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={cameraState === 'scanning' ? stopCamera : startCamera}>
            <span className="material-symbols-outlined icon-sm">{cameraState === 'scanning' ? 'videocam_off' : 'qr_code_scanner'}</span>
            {cameraState === 'scanning' ? t('qr.stopCamera') : t('qr.startCamera')}
          </button>
        </div>
      </div>

      <div className="chart-container" style={{ padding: 20, marginBottom: 20 }}>
        <form onSubmit={e => { e.preventDefault(); resolveCode() }} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <div className="search-bar" style={{ flex: 1, minWidth: 260 }}>
            <span className="material-symbols-outlined icon">qr_code</span>
            <input value={code} onChange={e => setCode(e.target.value)} placeholder={t('qr.placeholder')} />
          </div>
          <button className="btn btn-primary" disabled={loading}>
            {loading ? <div className="spinner-sm" /> : <span className="material-symbols-outlined icon-sm">search</span>}
            {t('qr.resolve')}
          </button>
        </form>

        {cameraState !== 'idle' && (
          <div style={{ marginTop: 16 }}>
            {cameraState === 'unsupported' || cameraState === 'blocked' ? (
              <EmptyState icon="no_photography" message={cameraState === 'unsupported' ? t('qr.unsupported') : t('qr.blocked')} />
            ) : (
              <video ref={videoRef} muted playsInline style={{ width: '100%', maxHeight: 360, borderRadius: 8, background: '#000', objectFit: 'cover' }} />
            )}
          </div>
        )}
      </div>

      {asset && (
        <div className="chart-container" style={{ padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: 4 }}>{t('qr.assetFound')}</div>
              <h2 style={{ margin: 0, fontSize: '1.25rem' }}>{asset.name}</h2>
              <div className="mono" style={{ color: 'var(--primary)', marginTop: 4 }}>{asset.asset_tag || `#${asset.id}`}</div>
            </div>
            <span className={`badge ${asset.current_status === 'Active' ? 'badge-active' : 'badge-storage'}`}>{asset.current_status}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginTop: 18 }}>
            <button className="btn btn-primary" onClick={() => navigate(`/assets/${assetId}`)}>
              <span className="material-symbols-outlined icon-sm">open_in_new</span>
              {t('qr.openAsset')}
            </button>
            <button className="btn btn-secondary" onClick={() => navigate(`/stock?asset_id=${assetId}`)}>
              <span className="material-symbols-outlined icon-sm">inventory_2</span>
              {t('qr.stockMovement')}
            </button>
            <button className="btn btn-secondary" onClick={() => navigate(`/maintenance?asset_id=${assetId}`)}>
              <span className="material-symbols-outlined icon-sm">build</span>
              {t('qr.maintenance')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
