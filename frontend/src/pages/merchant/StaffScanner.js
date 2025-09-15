import React, { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { QrCode, Users, TrendingUp, Clock, Gift, DollarSign, Search } from 'lucide-react';
import QRCodeScanner from '../../components/QRCodeScanner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/Select';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';

const StaffScanner = () => {
  const [isScanning, setIsScanning] = useState(false);
  const [selectedCard, setSelectedCard] = useState('');
  const [transactionAmount, setTransactionAmount] = useState('');
  const [loyaltyCards, setLoyaltyCards] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({
    todayTransactions: 0,
    todayRevenue: 0,
    activeCustomers: 0
  });
  const { user } = useAuth();

  // Load merchant's loyalty cards
  useEffect(() => {
    const loadLoyaltyCards = async () => {
      try {
        const response = await api.getLoyaltyCards();
        if (response.success) {
          setLoyaltyCards(response.data.cards || []);
          if (response.data.cards.length > 0) {
            setSelectedCard(response.data.cards[0].id);
          }
        }
      } catch (error) {
        console.error('Failed to load loyalty cards:', error);
        toast.error('Failed to load loyalty cards');
      }
    };

    const loadStats = async () => {
      try {
        const response = await api.getDashboardStats();
        if (response.success) {
          setStats({
            todayTransactions: response.data.todayTransactions || 0,
            todayRevenue: response.data.todayRevenue || 0,
            activeCustomers: response.data.activeCustomers || 0
          });
        }
      } catch (error) {
        console.error('Failed to load stats:', error);
      }
    };

    loadLoyaltyCards();
    loadStats();
  }, []);

  const handleScanSuccess = async (result) => {
    if (!selectedCard) {
      toast.error('Please select a loyalty card first');
      return;
    }

    if (!transactionAmount || parseFloat(transactionAmount) <= 0) {
      toast.error('Please enter a valid transaction amount');
      return;
    }

    setLoading(true);
    try {
      const response = await api.scanQRCode({
        qrData: result,
        loyaltyCardId: selectedCard,
        transactionAmount: parseFloat(transactionAmount),
        merchantId: user.id
      });

      if (response.success) {
        const { transaction, customer, pointsEarned, rewardEarned } = response.data;
        
        // Add to recent transactions
        setRecentTransactions(prev => [{
          id: transaction.id,
          timestamp: new Date(),
          customerName: customer.name,
          customerEmail: customer.email,
          amount: transaction.amount,
          pointsEarned,
          rewardEarned,
          loyaltyCard: loyaltyCards.find(card => card.id === selectedCard)
        }, ...prev.slice(0, 9)]); // Keep last 10 transactions

        // Update stats
        setStats(prev => ({
          ...prev,
          todayTransactions: prev.todayTransactions + 1,
          todayRevenue: prev.todayRevenue + transaction.amount
        }));

        // Show success message
        if (rewardEarned) {
          toast.success(`🎉 Customer earned a reward: ${rewardEarned.name}!`);
        } else {
          toast.success(`✨ Transaction processed! Customer earned ${pointsEarned} points.`);
        }

        // Reset form
        setTransactionAmount('');
        setIsScanning(false);
      } else {
        toast.error(response.message || 'Failed to process transaction');
      }
    } catch (error) {
      console.error('Transaction error:', error);
      toast.error(error.response?.data?.message || 'Failed to process transaction');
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

  const selectedCardData = loyaltyCards.find(card => card.id === selectedCard);

  return (
    <div className="container mx-auto px-4 py-6 max-w-6xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Staff Scanner</h1>
        <p className="text-gray-600">
          Scan customer QR codes to process transactions and award points
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Today's Transactions</p>
                <p className="text-2xl font-bold">{stats.todayTransactions}</p>
              </div>
              <TrendingUp className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Today's Revenue</p>
                <p className="text-2xl font-bold">${stats.todayRevenue.toFixed(2)}</p>
              </div>
              <DollarSign className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Customers</p>
                <p className="text-2xl font-bold">{stats.activeCustomers}</p>
              </div>
              <Users className="h-8 w-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scanner Section */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <QrCode className="h-5 w-5" />
                Process Transaction
              </CardTitle>
              <CardDescription>
                Scan customer QR code to process their transaction
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Loyalty Card Selection */}
              <div>
                <label className="block text-sm font-medium mb-2">Select Loyalty Card</label>
                <Select value={selectedCard} onValueChange={setSelectedCard}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a loyalty card" />
                  </SelectTrigger>
                  <SelectContent>
                    {loyaltyCards.map((card) => (
                      <SelectItem key={card.id} value={card.id}>
                        {card.title} ({card.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedCardData && (
                  <div className="mt-2 p-2 bg-gray-50 rounded text-sm">
                    <p><strong>Type:</strong> {selectedCardData.type}</p>
                    <p><strong>Points per $:</strong> {selectedCardData.pointsPerDollar || 1}</p>
                    {selectedCardData.type === 'STAMPS' && (
                      <p><strong>Stamps needed:</strong> {selectedCardData.stampsRequired}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Transaction Amount */}
              <div>
                <label className="block text-sm font-medium mb-2">Transaction Amount ($)</label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={transactionAmount}
                  onChange={(e) => setTransactionAmount(e.target.value)}
                  placeholder="Enter amount"
                  className="w-full"
                />
              </div>

              {/* Scanner */}
              {!isScanning ? (
                <div className="text-center py-6">
                  <QrCode className="h-12 w-12 mx-auto text-gray-400 mb-3" />
                  <p className="text-gray-600 mb-4">
                    Ready to scan customer QR code?
                  </p>
                  <Button 
                    onClick={() => setIsScanning(true)}
                    disabled={!selectedCard || !transactionAmount}
                    className="w-full"
                    size="lg"
                  >
                    Start Scanning
                  </Button>
                  {(!selectedCard || !transactionAmount) && (
                    <p className="text-xs text-gray-500 mt-2">
                      Please select a loyalty card and enter transaction amount
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <QRCodeScanner
                    mode="staff"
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
            </CardContent>
          </Card>
        </div>

        {/* Recent Transactions */}
        <div>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Recent Transactions
              </CardTitle>
              <CardDescription>
                Latest customer transactions processed
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentTransactions.length === 0 ? (
                <div className="text-center py-8">
                  <Search className="h-12 w-12 mx-auto text-gray-400 mb-3" />
                  <p className="text-gray-600 mb-2">No transactions yet</p>
                  <p className="text-sm text-gray-500">
                    Start scanning customer QR codes to see transactions here
                  </p>
                </div>
              ) : (
                <div className="space-y-3 max-h-96 overflow-y-auto">
                  {recentTransactions.map((transaction) => (
                    <div 
                      key={transaction.id}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-medium text-sm">{transaction.customerName}</h4>
                          {transaction.rewardEarned && (
                            <Badge variant="secondary" className="text-xs">
                              <Gift className="h-3 w-3 mr-1" />
                              Reward!
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-gray-600">{transaction.customerEmail}</p>
                        <p className="text-xs text-gray-600">{transaction.loyaltyCard?.title}</p>
                        <p className="text-xs text-gray-500">{formatTime(transaction.timestamp)}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          ${transaction.amount.toFixed(2)}
                        </div>
                        {transaction.rewardEarned ? (
                          <div className="text-xs text-green-600 font-medium">
                            🎁 {transaction.rewardEarned.name}
                          </div>
                        ) : (
                          <div className="text-xs text-blue-600 font-medium">
                            +{transaction.pointsEarned} pts
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default StaffScanner;