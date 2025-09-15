import React, { useState, useRef, useEffect } from 'react';
import { Html5QrcodeScanner, Html5Qrcode } from 'html5-qrcode';
import { Camera, X, Loader2, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import { toast } from 'react-hot-toast';

const QRCodeScanner = ({ 
  onScanSuccess, 
  onScanError, 
  onClose, 
  isOpen = false,
  scanMode = 'enrollment' // 'enrollment' | 'staff' | 'custom'
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [error, setError] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [cameraPermission, setCameraPermission] = useState('prompt'); // 'granted' | 'denied' | 'prompt'
  const [scannerInstance, setScannerInstance] = useState(null);
  const scannerRef = useRef(null);
  const { user } = useAuth();

  // Scanner configuration
  const scannerConfig = {
    fps: 10,
    qrbox: { width: 250, height: 250 },
    aspectRatio: 1.0,
    disableFlip: false,
    videoConstraints: {
      facingMode: 'environment' // Use back camera
    }
  };

  // Initialize scanner when component opens
  useEffect(() => {
    if (isOpen && !scannerInstance) {
      initializeScanner();
    }

    return () => {
      cleanupScanner();
    };
  }, [isOpen]);

  // Check camera permissions
  useEffect(() => {
    checkCameraPermissions();
  }, []);

  const checkCameraPermissions = async () => {
    try {
      const permissions = await navigator.permissions.query({ name: 'camera' });
      setCameraPermission(permissions.state);
      
      permissions.addEventListener('change', () => {
        setCameraPermission(permissions.state);
      });
    } catch (error) {
      console.warn('Camera permissions check not supported:', error);
    }
  };

  const initializeScanner = async () => {
    try {
      setError(null);
      setIsScanning(true);

      // Check if camera is available
      const cameras = await Html5Qrcode.getCameras();
      if (cameras.length === 0) {
        throw new Error('No cameras found on this device');
      }

      // Create scanner instance
      const scanner = new Html5QrcodeScanner(
        'qr-scanner-container',
        scannerConfig,
        false // verbose logging
      );

      // Set up scan handlers
      scanner.render(
        handleScanSuccess,
        handleScanError
      );

      setScannerInstance(scanner);

    } catch (error) {
      console.error('Scanner initialization failed:', error);
      setError(error.message || 'Failed to initialize camera scanner');
      setIsScanning(false);
    }
  };

  const handleScanSuccess = async (decodedText, decodedResult) => {
    try {
      setIsProcessing(true);
      setError(null);

      // Stop scanning temporarily
      if (scannerInstance) {
        scannerInstance.pause();
      }

      // Process the scanned QR code based on mode
      let result;
      switch (scanMode) {
        case 'enrollment':
          result = await processEnrollmentQR(decodedText);
          break;
        case 'staff':
          result = await processStaffQR(decodedText);
          break;
        case 'custom':
          result = await processCustomQR(decodedText);
          break;
        default:
          throw new Error('Invalid scan mode');
      }

      setScanResult(result);
      
      // Call success callback
      if (onScanSuccess) {
        onScanSuccess(result);
      }

      // Show success message
      toast.success(result.message || 'QR code scanned successfully!');

    } catch (error) {
      console.error('QR scan processing failed:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Failed to process QR code';
      setError(errorMessage);
      
      // Call error callback
      if (onScanError) {
        onScanError(error);
      }

      toast.error(errorMessage);

      // Resume scanning after error
      setTimeout(() => {
        if (scannerInstance) {
          scannerInstance.resume();
        }
      }, 2000);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleScanError = (error) => {
    // Ignore common scanning errors (no QR code found, etc.)
    if (error.includes('NotFoundException') || error.includes('No QR code found')) {
      return;
    }
    
    console.warn('QR scan error:', error);
  };

  const processEnrollmentQR = async (qrData) => {
    if (user?.role !== 'CUSTOMER') {
      throw new Error('Only customers can join loyalty programs');
    }

    const response = await apiService.scanQRCode({ qrData });
    return response.data;
  };

  const processStaffQR = async (qrData) => {
    // Validate staff QR code format
    let parsedData;
    try {
      parsedData = JSON.parse(qrData);
    } catch {
      throw new Error('Invalid QR code format');
    }

    if (parsedData.type !== 'STAFF_ACTION') {
      throw new Error('This is not a valid staff QR code');
    }

    return {
      type: 'staff_action',
      action: parsedData.action,
      cardId: parsedData.cardId,
      staffCode: parsedData.staffCode,
      message: `Staff action: ${parsedData.action}`
    };
  };

  const processCustomQR = async (qrData) => {
    // Validate QR code format
    const response = await apiService.validateQRCode({ qrData });
    return {
      type: 'custom',
      isValid: response.data.isValid,
      qrType: response.data.type,
      message: response.data.isValid ? 'Valid QR code detected' : 'Invalid QR code format'
    };
  };

  const cleanupScanner = () => {
    if (scannerInstance) {
      try {
        scannerInstance.clear();
      } catch (error) {
        console.warn('Scanner cleanup error:', error);
      }
      setScannerInstance(null);
    }
    setIsScanning(false);
    setScanResult(null);
    setError(null);
    setIsProcessing(false);
  };

  const handleClose = () => {
    cleanupScanner();
    if (onClose) {
      onClose();
    }
  };

  const handleRetry = () => {
    setError(null);
    setScanResult(null);
    if (scannerInstance) {
      scannerInstance.resume();
    } else {
      initializeScanner();
    }
  };

  const requestCameraPermission = async () => {
    try {
      await navigator.mediaDevices.getUserMedia({ video: true });
      setCameraPermission('granted');
      initializeScanner();
    } catch (error) {
      setCameraPermission('denied');
      setError('Camera permission denied. Please enable camera access to scan QR codes.');
    }
  };

  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-75">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b">
          <div className="flex items-center space-x-2">
            <Camera className="h-5 w-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-gray-900">
              {scanMode === 'enrollment' && 'Join Loyalty Program'}
              {scanMode === 'staff' && 'Staff Scanner'}
              {scanMode === 'custom' && 'QR Code Scanner'}
            </h3>
          </div>
          <button
            onClick={handleClose}
            className="p-1 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4">
          {/* Camera Permission Request */}
          {cameraPermission === 'denied' && (
            <div className="text-center py-8">
              <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
              <h4 className="text-lg font-medium text-gray-900 mb-2">Camera Access Required</h4>
              <p className="text-gray-600 mb-4">
                Please enable camera access to scan QR codes.
              </p>
              <button
                onClick={requestCameraPermission}
                className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
              >
                Enable Camera
              </button>
            </div>
          )}

          {/* Scanner Container */}
          {cameraPermission !== 'denied' && (
            <div className="space-y-4">
              {/* Instructions */}
              <div className="text-center text-sm text-gray-600">
                {scanMode === 'enrollment' && 'Point your camera at the loyalty card QR code to join the program'}
                {scanMode === 'staff' && 'Scan staff QR code to perform actions'}
                {scanMode === 'custom' && 'Point your camera at any QR code to scan'}
              </div>

              {/* Scanner */}
              <div className="relative">
                <div id="qr-scanner-container" className="w-full" />
                
                {/* Processing Overlay */}
                {isProcessing && (
                  <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center rounded-lg">
                    <div className="bg-white p-4 rounded-lg flex items-center space-x-2">
                      <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                      <span className="text-sm font-medium">Processing...</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Success Result */}
              {scanResult && (
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <CheckCircle className="h-5 w-5 text-green-600 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="text-sm font-medium text-green-900">
                        Success!
                      </h4>
                      <p className="text-sm text-green-700 mt-1">
                        {scanResult.message}
                      </p>
                      {scanResult.loyaltyCard && (
                        <div className="mt-2 text-xs text-green-600">
                          <p><strong>Program:</strong> {scanResult.loyaltyCard.title}</p>
                          <p><strong>Business:</strong> {scanResult.loyaltyCard.merchant.businessName}</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Error Display */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                  <div className="flex items-start space-x-3">
                    <AlertCircle className="h-5 w-5 text-red-600 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="text-sm font-medium text-red-900">
                        Scan Failed
                      </h4>
                      <p className="text-sm text-red-700 mt-1">
                        {error}
                      </p>
                      <button
                        onClick={handleRetry}
                        className="mt-2 text-sm text-red-600 hover:text-red-800 font-medium flex items-center space-x-1"
                      >
                        <RefreshCw className="h-4 w-4" />
                        <span>Try Again</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-gray-50 border-t">
          <div className="flex justify-between items-center">
            <p className="text-xs text-gray-500">
              Make sure the QR code is clearly visible
            </p>
            <button
              onClick={handleClose}
              className="text-sm text-gray-600 hover:text-gray-800 font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QRCodeScanner;