import { useEffect, useRef, useState } from 'react'
import { Button, Glass, Menu, Modal, ModalBody, Spinner } from 'glisse'
import { Camera, ImageUp, Trash2 } from 'lucide-react'
import { useLanguage } from '../../app/language'
import { fileToAvatar, squareAvatar } from './avatarImage'

type Props = { avatar: string | null; initial: string; onPhoto: (dataUrl: string) => void; onRemove: () => void; onError: () => void }

/** The avatar is the trigger of a Glisse Menu: choose a photo, take one with the camera, or remove it. The camera runs only while its Modal is open. */
export function AvatarPicker({ avatar, initial, onPhoto, onRemove, onError }: Props) {
  const { t } = useLanguage()
  const [cameraOpen, setCameraOpen] = useState(false)
  const [camera, setCamera] = useState<'starting' | 'ready' | 'denied' | 'missing'>('starting')
  const file = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)

  const stop = () => { stream.current?.getTracks().forEach(track => track.stop()); stream.current = null }
  const closeCamera = () => { stop(); setCameraOpen(false) }

  useEffect(() => {
    if (!cameraOpen) return
    let alive = true
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false }).then(media => {
      if (!alive) return media.getTracks().forEach(track => track.stop())
      stream.current = media
      if (video.current) { video.current.srcObject = media; void video.current.play() }
      setCamera('ready')
    }, error => { if (alive) setCamera(error?.name === 'NotFoundError' ? 'missing' : 'denied') })
    return () => { alive = false; stop() }
  }, [cameraOpen])

  function capture() {
    const el = video.current
    if (!el || !el.videoWidth) return
    onPhoto(squareAvatar(el, el.videoWidth, el.videoHeight))
    closeCamera()
  }
  async function picked(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = ''
    if (!chosen) return
    try { onPhoto(await fileToAvatar(chosen)) } catch { onError() }
  }

  return (
    <div className="acct-avatar-wrap">
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => void picked(e)} />
      <span className="acct-avatar" aria-hidden="true">{avatar ? <img src={avatar} alt="" /> : initial}</span>
      <Menu className="acct-avatar-menu" aria-label={t('Profile photo')} align="start" icon={<span />}
        items={[
          { label: t('Choose a photo'), icon: <ImageUp size={16} aria-hidden="true" />, onSelect: () => file.current?.click() },
          { label: t('Take a photo'), icon: <Camera size={16} aria-hidden="true" />, onSelect: () => { setCamera('starting'); setCameraOpen(true) } },
          ...(avatar ? ['separator' as const, { label: t('Remove photo'), icon: <Trash2 size={16} aria-hidden="true" />, destructive: true, onSelect: onRemove }] : []),
        ]} />
      <Modal open={cameraOpen} onOpenChange={next => { if (!next) closeCamera() }} title={t('Take a photo')}
        footer={<><Button onClick={closeCamera}>{t('Cancel')}</Button><Button variant="filled" disabled={camera !== 'ready'} onClick={capture}>{t('Capture')}</Button></>}>
        <ModalBody>
          <Glass className="avatar-frame">
            <video ref={video} muted playsInline aria-label={t('Camera preview')} />
            {camera === 'starting' && <Spinner size="lg" aria-label={t('Starting camera…')} />}
            {(camera === 'denied' || camera === 'missing') && <p role="alert">{t(camera === 'missing' ? 'No camera found.' : 'Camera is blocked. Allow camera access in your browser.')}</p>}
          </Glass>
        </ModalBody>
      </Modal>
    </div>
  )
}
