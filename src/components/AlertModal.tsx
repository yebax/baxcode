import { create } from 'zustand'

interface AlertState {
  show: boolean
  message: string
  title?: string
  showAlert: (message: string, title?: string) => void
  hideAlert: () => void
}

export const useAlertStore = create<AlertState>((set) => ({
  show: false,
  message: '',
  title: undefined,
  showAlert: (message: string, title?: string) => set({ show: true, message, title }),
  hideAlert: () => set({ show: false, message: '', title: undefined })
}))

export const showAlert = (message: string, title?: string) => {
  useAlertStore.getState().showAlert(message, title)
}

const AlertModal = () => {
  const { show, message, title, hideAlert } = useAlertStore()

  if (!show) return null

  return (
    <div className="config-form-overlay" onClick={hideAlert}>
      <div className="alert-modal" onClick={(e) => e.stopPropagation()}>
        {title && <h3 className="alert-title">{title}</h3>}
        <div className="alert-content">
          <span className="alert-icon">ℹ</span>
          <p className="alert-message">{message}</p>
        </div>
        <div className="form-actions">
          <button className="save-btn" onClick={hideAlert}>
            确定
          </button>
        </div>
      </div>
    </div>
  )
}

export default AlertModal
