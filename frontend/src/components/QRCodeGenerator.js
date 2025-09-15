import React, { useState, useRef } from 'react';
import { QrCode, Download, Copy, Share2, Settings, Palette, Calendar, Loader2 } from 'lucide-react';
import { apiService } from '../services/api';
import { toast } from 'react-hot-toast';

const QRCodeGenerator = ({ loyaltyCard, onGenerated }) => {
  const [qrCode, setQrCode] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [options, setOptions] = useState({
    size: 256,
    darkColor: '#000000',
    lightColor: '#FFFFFF',
    expiresAt: null
  });
  const canvasRef = useRef(null);

  const generateQRCode = async () => {
    try {
      setIsGenerating(true);
      
      const generateOptions = {
        ...options,
        expiresAt: options.expiresAt ? new Date(options.expiresAt).toISOString() : null
      };

      const response = await apiService.generateQRCode(loyaltyCard.id, { options: generateOptions });
      setQrCode(response.data);
      
      if (onGenerated) {
        onGenerated(response.data);
      }
      
      toast.success('QR code generated successfully!');
    } catch (error) {
      console.error('QR generation failed:', error);
      toast.error(error.response?.data?.message || 'Failed to generate QR code');
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadQRCode = () => {
    if (!qrCode?.qrCodeImage?.dataURL) return;

    const link = document.createElement('a');
    link.download = `${loyaltyCard.title.replace(/\s+/g, '_')}_QR.png`;
    link.href = qrCode.qrCodeImage.dataURL;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success('QR code downloaded!');
  };

  const copyQRCode = async () => {
    if (!qrCode?.qrCodeImage?.dataURL) return;

    try {
      // Convert data URL to blob
      const response = await fetch(qrCode.qrCodeImage.dataURL);
      const blob = await response.blob();
      
      // Copy to clipboard
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      
      toast.success('QR code copied to clipboard!');
    } catch (error) {
      // Fallback: copy the data URL as text
      try {
        await navigator.clipboard.writeText(qrCode.qrCodeImage.dataURL);
        toast.success('QR code data copied to clipboard!');
      } catch (fallbackError) {
        toast.error('Failed to copy QR code');
      }
    }
  };

  const shareQRCode = async () => {
    if (!qrCode?.qrCodeImage?.dataURL) return;

    try {
      if (navigator.share) {
        // Convert data URL to blob for sharing
        const response = await fetch(qrCode.qrCodeImage.dataURL);
        const blob = await response.blob();
        const file = new File([blob], `${loyaltyCard.title}_QR.png`, { type: 'image/png' });
        
        await navigator.share({
          title: `Join ${loyaltyCard.title}`,
          text: `Scan this QR code to join our loyalty program: ${loyaltyCard.title}`,
          files: [file]
        });
      } else {
        // Fallback: copy share text
        const shareText = `Join ${loyaltyCard.title} loyalty program! Scan the QR code to get started.`;
        await navigator.clipboard.writeText(shareText);
        toast.success('Share text copied to clipboard!');
      }
    } catch (error) {
      toast.error('Failed to share QR code');
    }
  };

  const handleOptionChange = (key, value) => {
    setOptions(prev => ({ ...prev, [key]: value }));
  };

  const formatExpiryDate = (dateString) => {
    if (!dateString) return 'Never';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-100 rounded-lg">
            <QrCode className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">QR Code Generator</h3>
            <p className="text-sm text-gray-600">Generate QR code for {loyaltyCard.title}</p>
          </div>
        </div>
        
        <button
          onClick={() => setShowOptions(!showOptions)}
          className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          title="Customize options"
        >
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* Options Panel */}
      {showOptions && (
        <div className="mb-6 p-4 bg-gray-50 rounded-lg border">
          <h4 className="text-sm font-medium text-gray-900 mb-4 flex items-center">
            <Palette className="h-4 w-4 mr-2" />
            Customization Options
          </h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Size */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Size (pixels)
              </label>
              <select
                value={options.size}
                onChange={(e) => handleOptionChange('size', parseInt(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value={128}>128x128</option>
                <option value={256}>256x256</option>
                <option value={512}>512x512</option>
                <option value={1024}>1024x1024</option>
              </select>
            </div>

            {/* Dark Color */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Dark Color
              </label>
              <div className="flex space-x-2">
                <input
                  type="color"
                  value={options.darkColor}
                  onChange={(e) => handleOptionChange('darkColor', e.target.value)}
                  className="w-12 h-10 border border-gray-300 rounded cursor-pointer"
                />
                <input
                  type="text"
                  value={options.darkColor}
                  onChange={(e) => handleOptionChange('darkColor', e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="#000000"
                />
              </div>
            </div>

            {/* Light Color */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Light Color
              </label>
              <div className="flex space-x-2">
                <input
                  type="color"
                  value={options.lightColor}
                  onChange={(e) => handleOptionChange('lightColor', e.target.value)}
                  className="w-12 h-10 border border-gray-300 rounded cursor-pointer"
                />
                <input
                  type="text"
                  value={options.lightColor}
                  onChange={(e) => handleOptionChange('lightColor', e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="#FFFFFF"
                />
              </div>
            </div>

            {/* Expiry Date */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2 flex items-center">
                <Calendar className="h-4 w-4 mr-1" />
                Expiry Date (Optional)
              </label>
              <input
                type="datetime-local"
                value={options.expiresAt || ''}
                onChange={(e) => handleOptionChange('expiresAt', e.target.value)}
                min={new Date().toISOString().slice(0, 16)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>
      )}

      {/* QR Code Display */}
      <div className="text-center mb-6">
        {qrCode ? (
          <div className="inline-block">
            <div className="p-4 bg-white border-2 border-gray-200 rounded-lg shadow-sm">
              <img
                src={qrCode.qrCodeImage.dataURL}
                alt="QR Code"
                className="mx-auto"
                style={{ width: Math.min(options.size, 300), height: Math.min(options.size, 300) }}
              />
            </div>
            
            {/* QR Code Info */}
            <div className="mt-4 text-sm text-gray-600 space-y-1">
              <p><strong>Code ID:</strong> {qrCode.enrollmentCode}</p>
              <p><strong>Expires:</strong> {formatExpiryDate(qrCode.expiresAt)}</p>
              <p><strong>Created:</strong> {new Date(qrCode.createdAt).toLocaleDateString()}</p>
            </div>
          </div>
        ) : (
          <div className="py-12">
            <div className="w-32 h-32 mx-auto bg-gray-100 rounded-lg flex items-center justify-center mb-4">
              <QrCode className="h-16 w-16 text-gray-400" />
            </div>
            <p className="text-gray-500">No QR code generated yet</p>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="space-y-3">
        {/* Generate Button */}
        <button
          onClick={generateQRCode}
          disabled={isGenerating}
          className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center space-x-2"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Generating...</span>
            </>
          ) : (
            <>
              <QrCode className="h-5 w-5" />
              <span>{qrCode ? 'Regenerate QR Code' : 'Generate QR Code'}</span>
            </>
          )}
        </button>

        {/* Action Buttons */}
        {qrCode && (
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={downloadQRCode}
              className="flex items-center justify-center space-x-2 py-2 px-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              <Download className="h-4 w-4" />
              <span className="text-sm">Download</span>
            </button>
            
            <button
              onClick={copyQRCode}
              className="flex items-center justify-center space-x-2 py-2 px-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              <Copy className="h-4 w-4" />
              <span className="text-sm">Copy</span>
            </button>
            
            <button
              onClick={shareQRCode}
              className="flex items-center justify-center space-x-2 py-2 px-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              <Share2 className="h-4 w-4" />
              <span className="text-sm">Share</span>
            </button>
          </div>
        )}
      </div>

      {/* Usage Instructions */}
      <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
        <h4 className="text-sm font-medium text-blue-900 mb-2">How to use:</h4>
        <ul className="text-sm text-blue-800 space-y-1">
          <li>• Share this QR code with customers to let them join your loyalty program</li>
          <li>• Customers can scan it with their phone camera or loyalty app</li>
          <li>• Display it in your store, on receipts, or share digitally</li>
          <li>• Monitor scans and enrollments in your analytics dashboard</li>
        </ul>
      </div>
    </div>
  );
};

export default QRCodeGenerator;