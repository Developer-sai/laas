import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { QrCode, History, Gift, AlertCircle } from 'lucide-react';
import QRCodeScanner from '../../components/QRCodeScanner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';

const ScanQR = () => {
  const [isScanning, setIsScanning] = useState(false);
  const [scanHistory, setScanHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const handleScanSuccess = async (result) => {
    setLoading(true);
    try {
      const response = await api.scanQRCode({
        qrData: result,
        customerId: user.id
      });

      if (response.success) {
        const { transaction, loyaltyCard, pointsEarned, rewardEarned } = response.data;
        
        // Add to scan history
        setScanHistory(prev => [{
          id: Date.now(),
          timestamp: new Date(),
          merchantName: loyaltyCard.merchant.businessName,
          cardTitle: loyaltyCard.title,
          pointsEarned,
          rewardEarned,
          transactionAmount: transaction?.amount
        }, ...prev.slice(0, 9)]); // Keep last 10 scans

        // Show success message
        if (rewardEarned) {
          toast.success(`🎉 Reward earned! You got: ${rewardEarned.name}`);
        } else if (pointsEarned > 0) {
          toast.success(`✨ You earned ${pointsEarned} points!`);
        } else {
          toast.success('QR code scanned successfully!');
        }

        // Stop scanning after successful scan
        setIsScanning(false);
      } else {
        toast.error(response.message || 'Failed to process QR code');
      }
    } catch (error) {
      console.error('Scan error:', error);
      toast.error(error.response?.data?.message || 'Failed to scan QR code');
    } finally {
      setLoading(false);
    }
  };

  const handleScanError = (error) => {
    console.error('QR Scanner error:', error);
    toast.error('Failed to scan QR code. Please try again.');
  };

  const formatTime = (date) => {
    return new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      month: 'short',
      day: 'numeric'
    }).format(date);
  };

  return (
    <div className="container mx-auto px-4 py-6 max-w-4xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Scan QR Code</h1>
        <p className="text-gray-600">
          Scan QR codes from merchants to earn points and rewards
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scanner Section */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5" />
                QR Code Scanner
              </CardTitle>
              <CardDescription>
                Point your camera at a QR code to scan
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {!isScanning ? (
                  <div className="text-center py-8">
                    <QrCode className="h-16 w-16 mx-auto text-gray-400 mb-4" />
                    <p className="text-gray-600 mb-4">
                      Ready to scan? Click the button below to start
                    </p>
                    <Button 
                      onClick={() => setIsScanning(true)}
                      className="w-full"
                      size="lg"
                    >
                      Start Scanning
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <QRCodeScanner
                      mode="enrollment"
                      onScanSuccess={handleScanSuccess}
                      onScanError={handleScanError}
                      loading={loading}
                    />
                    <Button 
                      variant="outline" 
                      onClick={() => setIsScanning(false)}
                      className="w-full"
                    >
                      Stop Scanning
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Instructions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <AlertCircle className="h-5 w-5" />
                How to Scan
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm text-gray-600">
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-medium mt-0.5">
                    1
                  </div>
                  <p>Ask the merchant to show you their QR code</p>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-medium mt-0.5">
                    2
                  </div>
                  <p>Click "Start Scanning" and point your camera at the code</p>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-medium mt-0.5">
                    3
                  </div>
                  <p>Wait for the scan to complete and earn your points!</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Scan History */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5" />
                Recent Scans
              </CardTitle>
              <CardDescription>
                Your latest QR code scans and rewards
              </CardDescription>
            </CardHeader>
            <CardContent>
              {scanHistory.length === 0 ? (
                <div className="text-center py-8">
                  <History className="h-12 w-12 mx-auto text-gray-400 mb-3" />
                  <p className="text-gray-600 mb-2">No scans yet</p>
                  <p className="text-sm text-gray-500">
                    Start scanning QR codes to see your history here
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {scanHistory.map((scan) => (
                    <div 
                      key={scan.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-medium text-sm">{scan.merchantName}</h4>
                          {scan.rewardEarned && (
                            <Badge variant="secondary" className="text-xs">
                              <Gift className="h-3 w-3 mr-1" />
                              Reward!
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-gray-600">{scan.cardTitle}</p>
                        <p className="text-xs text-gray-500">{formatTime(scan.timestamp)}</p>
                      </div>
                      <div className="text-right">
                        {scan.rewardEarned ? (
                          <div className="text-xs text-green-600 font-medium">
                            🎁 {scan.rewardEarned.name}
                          </div>
                        ) : (
                          <div className="text-xs text-blue-600 font-medium">
                            +{scan.pointsEarned} pts
                          </div>
                        )}
                        {scan.transactionAmount && (
                          <div className="text-xs text-gray-500">
                            ${scan.transactionAmount.toFixed(2)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <div className="mt-4 space-y-2">
            <Button 
              variant="outline" 
              onClick={() => navigate('/my-cards')}
              className="w-full"
            >
              View My Cards
            </Button>
            <Button 
              variant="outline" 
              onClick={() => navigate('/transactions')}
              className="w-full"
            >
              View All Transactions
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ScanQR;