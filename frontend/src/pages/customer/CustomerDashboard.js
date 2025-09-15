import React, { useState, useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { loyaltyCardService, transactionService } from '../../services/api';
import { 
  CreditCard, 
  Gift, 
  TrendingUp, 
  Star, 
  Plus, 
  QrCode, 
  Bell, 
  Settings,
  Award,
  Calendar,
  ArrowRight,
  Wallet
} from 'lucide-react';

const CustomerDashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    totalCards: 0,
    totalPoints: 0,
    totalStamps: 0,
    availableRewards: 0
  });
  const [recentCards, setRecentCards] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setIsLoading(true);
      
      // Fetch user's loyalty cards
      const cardsResponse = await loyaltyCardService.getMyCards({ limit: 6 });
      const cards = cardsResponse.data.cards || [];
      
      // Fetch recent transactions
      const transactionsResponse = await transactionService.getTransactions({ 
        limit: 5,
        sortBy: 'createdAt',
        sortOrder: 'desc'
      });
      const transactions = transactionsResponse.data.transactions || [];
      
      // Calculate stats
      const totalPoints = cards.reduce((sum, card) => {
        return sum + (card.customerProgress?.currentPoints || 0);
      }, 0);
      
      const totalStamps = cards.reduce((sum, card) => {
        return sum + (card.customerProgress?.currentStamps || 0);
      }, 0);
      
      const availableRewards = cards.reduce((sum, card) => {
        const progress = card.customerProgress;
        if (card.type === 'POINTS' && progress?.currentPoints >= card.pointsRequired) {
          return sum + Math.floor(progress.currentPoints / card.pointsRequired);
        }
        if (card.type === 'STAMPS' && progress?.currentStamps >= card.stampsRequired) {
          return sum + 1;
        }
        return sum;
      }, 0);
      
      setStats({
        totalCards: cards.length,
        totalPoints,
        totalStamps,
        availableRewards
      });
      
      setRecentCards(cards);
      setRecentTransactions(transactions);
      
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setError('Failed to load dashboard data');
    } finally {
      setIsLoading(false);
    }
  };

  const getCardTypeIcon = (type) => {
    switch (type) {
      case 'STAMPS':
        return Star;
      case 'POINTS':
        return Award;
      case 'CASHBACK':
        return Wallet;
      default:
        return CreditCard;
    }
  };

  const getProgressPercentage = (card) => {
    const progress = card.customerProgress;
    if (!progress) return 0;
    
    switch (card.type) {
      case 'STAMPS':
        return Math.min((progress.currentStamps / card.stampsRequired) * 100, 100);
      case 'POINTS':
        return Math.min((progress.currentPoints / card.pointsRequired) * 100, 100);
      case 'CASHBACK':
        return Math.min((progress.currentSpent / card.spendingTarget) * 100, 100);
      default:
        return 0;
    }
  };

  const formatTransactionType = (type) => {
    switch (type) {
      case 'EARN_POINTS':
        return 'Points Earned';
      case 'EARN_STAMPS':
        return 'Stamp Earned';
      case 'REDEEM_REWARD':
        return 'Reward Redeemed';
      case 'CASHBACK':
        return 'Cashback Earned';
      default:
        return type;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-6">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Welcome back, {user?.firstName}!
              </h1>
              <p className="text-gray-600">Manage your loyalty cards and track your rewards</p>
            </div>
            <div className="flex items-center space-x-4">
              <button className="p-2 text-gray-400 hover:text-gray-600 relative">
                <Bell className="h-6 w-6" />
                <span className="absolute -top-1 -right-1 h-4 w-4 bg-red-500 rounded-full text-xs text-white flex items-center justify-center">
                  3
                </span>
              </button>
              <button className="p-2 text-gray-400 hover:text-gray-600">
                <Settings className="h-6 w-6" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-md p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="p-2 bg-indigo-100 rounded-lg">
                <CreditCard className="h-6 w-6 text-indigo-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Cards</p>
                <p className="text-2xl font-bold text-gray-900">{stats.totalCards}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="p-2 bg-green-100 rounded-lg">
                <Award className="h-6 w-6 text-green-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Points</p>
                <p className="text-2xl font-bold text-gray-900">{stats.totalPoints.toLocaleString()}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Star className="h-6 w-6 text-yellow-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Total Stamps</p>
                <p className="text-2xl font-bold text-gray-900">{stats.totalStamps}</p>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center">
              <div className="p-2 bg-purple-100 rounded-lg">
                <Gift className="h-6 w-6 text-purple-600" />
              </div>
              <div className="ml-4">
                <p className="text-sm font-medium text-gray-600">Available Rewards</p>
                <p className="text-2xl font-bold text-gray-900">{stats.availableRewards}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Loyalty Cards */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-gray-900">My Loyalty Cards</h2>
                  <button className="flex items-center text-indigo-600 hover:text-indigo-700 text-sm font-medium">
                    <QrCode className="h-4 w-4 mr-1" />
                    Scan QR Code
                  </button>
                </div>
              </div>
              <div className="p-6">
                {recentCards.length === 0 ? (
                  <div className="text-center py-12">
                    <CreditCard className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No loyalty cards yet</h3>
                    <p className="text-gray-600 mb-4">Start collecting rewards by joining loyalty programs</p>
                    <button className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700">
                      <Plus className="h-4 w-4 mr-2" />
                      Join a Program
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {recentCards.map((card) => {
                      const IconComponent = getCardTypeIcon(card.type);
                      const progress = getProgressPercentage(card);
                      
                      return (
                        <div key={card.id} className="border rounded-lg p-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex items-center">
                              <div className="p-2 bg-gray-100 rounded-lg">
                                <IconComponent className="h-5 w-5 text-gray-600" />
                              </div>
                              <div className="ml-3">
                                <h3 className="font-medium text-gray-900">{card.title}</h3>
                                <p className="text-sm text-gray-600">{card.merchant?.businessName}</p>
                              </div>
                            </div>
                            <span className={`px-2 py-1 text-xs rounded-full ${
                              card.status === 'ACTIVE' 
                                ? 'bg-green-100 text-green-800' 
                                : 'bg-gray-100 text-gray-800'
                            }`}>
                              {card.status}
                            </span>
                          </div>
                          
                          <div className="mb-3">
                            <div className="flex justify-between text-sm text-gray-600 mb-1">
                              <span>Progress</span>
                              <span>{Math.round(progress)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 rounded-full h-2">
                              <div 
                                className="bg-indigo-600 h-2 rounded-full transition-all duration-300" 
                                style={{ width: `${progress}%` }}
                              ></div>
                            </div>
                          </div>
                          
                          <div className="flex justify-between items-center text-sm">
                            <div>
                              {card.type === 'STAMPS' && (
                                <span className="text-gray-600">
                                  {card.customerProgress?.currentStamps || 0} / {card.stampsRequired} stamps
                                </span>
                              )}
                              {card.type === 'POINTS' && (
                                <span className="text-gray-600">
                                  {card.customerProgress?.currentPoints || 0} / {card.pointsRequired} points
                                </span>
                              )}
                              {card.type === 'CASHBACK' && (
                                <span className="text-gray-600">
                                  ${card.customerProgress?.currentSpent || 0} / ${card.spendingTarget}
                                </span>
                              )}
                            </div>
                            <button className="text-indigo-600 hover:text-indigo-700 font-medium">
                              View Details
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                
                {recentCards.length > 0 && (
                  <div className="mt-6 text-center">
                    <button className="text-indigo-600 hover:text-indigo-700 font-medium flex items-center mx-auto">
                      View All Cards
                      <ArrowRight className="h-4 w-4 ml-1" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="space-y-6">
            {/* Recent Transactions */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Recent Activity</h2>
              </div>
              <div className="p-6">
                {recentTransactions.length === 0 ? (
                  <div className="text-center py-8">
                    <TrendingUp className="h-8 w-8 text-gray-400 mx-auto mb-2" />
                    <p className="text-gray-600">No recent activity</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recentTransactions.map((transaction) => (
                      <div key={transaction.id} className="flex items-center justify-between">
                        <div className="flex items-center">
                          <div className={`p-2 rounded-lg ${
                            transaction.type === 'REDEEM_REWARD' 
                              ? 'bg-red-100' 
                              : 'bg-green-100'
                          }`}>
                            {transaction.type === 'REDEEM_REWARD' ? (
                              <Gift className={`h-4 w-4 ${
                                transaction.type === 'REDEEM_REWARD' ? 'text-red-600' : 'text-green-600'
                              }`} />
                            ) : (
                              <Plus className="h-4 w-4 text-green-600" />
                            )}
                          </div>
                          <div className="ml-3">
                            <p className="text-sm font-medium text-gray-900">
                              {formatTransactionType(transaction.type)}
                            </p>
                            <p className="text-xs text-gray-600">
                              {transaction.loyaltyCard?.title}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-sm font-medium ${
                            transaction.type === 'REDEEM_REWARD' ? 'text-red-600' : 'text-green-600'
                          }`}>
                            {transaction.type === 'REDEEM_REWARD' ? '-' : '+'}
                            {transaction.pointsEarned || transaction.stampsEarned || transaction.amount || 0}
                            {transaction.type === 'EARN_STAMPS' ? ' stamps' : ' pts'}
                          </p>
                          <p className="text-xs text-gray-600">
                            {new Date(transaction.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                
                {recentTransactions.length > 0 && (
                  <div className="mt-4 text-center">
                    <button className="text-indigo-600 hover:text-indigo-700 text-sm font-medium">
                      View All Activity
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-semibold text-gray-900">Quick Actions</h2>
              </div>
              <div className="p-6 space-y-3">
                <button className="w-full flex items-center justify-between p-3 text-left border rounded-lg hover:bg-gray-50">
                  <div className="flex items-center">
                    <QrCode className="h-5 w-5 text-gray-600 mr-3" />
                    <span className="font-medium text-gray-900">Scan QR Code</span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-gray-400" />
                </button>
                
                <button className="w-full flex items-center justify-between p-3 text-left border rounded-lg hover:bg-gray-50">
                  <div className="flex items-center">
                    <Gift className="h-5 w-5 text-gray-600 mr-3" />
                    <span className="font-medium text-gray-900">Redeem Rewards</span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-gray-400" />
                </button>
                
                <button className="w-full flex items-center justify-between p-3 text-left border rounded-lg hover:bg-gray-50">
                  <div className="flex items-center">
                    <Wallet className="h-5 w-5 text-gray-600 mr-3" />
                    <span className="font-medium text-gray-900">Add to Wallet</span>
                  </div>
                  <ArrowRight className="h-4 w-4 text-gray-400" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomerDashboard;