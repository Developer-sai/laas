import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { 
  Plus, 
  Edit, 
  Trash2, 
  QrCode, 
  Users, 
  TrendingUp, 
  Eye, 
  MoreVertical,
  Download,
  Share2
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from '../../components/ui/DropdownMenu';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../../components/ui/Dialog';
import QRCodeGenerator from '../../components/QRCodeGenerator';
import { useAuth } from '../../hooks/useAuth';
import { api } from '../../services/api';

const LoyaltyCards = () => {
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedCard, setSelectedCard] = useState(null);
  const [showQRGenerator, setShowQRGenerator] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadLoyaltyCards();
  }, []);

  const loadLoyaltyCards = async () => {
    try {
      setLoading(true);
      const response = await api.getLoyaltyCards();
      if (response.success) {
        setCards(response.data.cards || []);
      } else {
        toast.error('Failed to load loyalty cards');
      }
    } catch (error) {
      console.error('Failed to load loyalty cards:', error);
      toast.error('Failed to load loyalty cards');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteCard = async (cardId) => {
    if (!window.confirm('Are you sure you want to delete this loyalty card? This action cannot be undone.')) {
      return;
    }

    try {
      const response = await api.deleteLoyaltyCard(cardId);
      if (response.success) {
        toast.success('Loyalty card deleted successfully');
        setCards(cards.filter(card => card.id !== cardId));
      } else {
        toast.error('Failed to delete loyalty card');
      }
    } catch (error) {
      console.error('Failed to delete loyalty card:', error);
      toast.error('Failed to delete loyalty card');
    }
  };

  const handleGenerateQR = (card) => {
    setSelectedCard(card);
    setShowQRGenerator(true);
  };

  const getCardTypeColor = (type) => {
    switch (type) {
      case 'POINTS':
        return 'bg-blue-100 text-blue-800';
      case 'STAMPS':
        return 'bg-green-100 text-green-800';
      case 'CASHBACK':
        return 'bg-purple-100 text-purple-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getStatusColor = (isActive) => {
    return isActive 
      ? 'bg-green-100 text-green-800' 
      : 'bg-red-100 text-red-800';
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 bg-gray-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Loyalty Cards</h1>
          <p className="text-gray-600">
            Manage your loyalty card programs and track customer engagement
          </p>
        </div>
        <Button asChild>
          <Link to="/merchant/cards/create">
            <Plus className="h-4 w-4 mr-2" />
            Create New Card
          </Link>
        </Button>
      </div>

      {/* Cards Grid */}
      {cards.length === 0 ? (
        <Card className="text-center py-12">
          <CardContent>
            <QrCode className="h-16 w-16 mx-auto text-gray-400 mb-4" />
            <h3 className="text-xl font-semibold mb-2">No Loyalty Cards Yet</h3>
            <p className="text-gray-600 mb-6">
              Create your first loyalty card to start engaging with customers
            </p>
            <Button asChild>
              <Link to="/merchant/cards/create">
                <Plus className="h-4 w-4 mr-2" />
                Create Your First Card
              </Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {cards.map((card) => (
            <Card key={card.id} className="hover:shadow-lg transition-shadow">
              <CardHeader className="pb-3">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <CardTitle className="text-lg mb-1">{card.title}</CardTitle>
                    <CardDescription className="text-sm">
                      {card.description}
                    </CardDescription>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm">
                        <MoreVertical className="h-4 w-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => navigate(`/merchant/cards/${card.id}/edit`)}>
                        <Edit className="h-4 w-4 mr-2" />
                        Edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleGenerateQR(card)}>
                        <QrCode className="h-4 w-4 mr-2" />
                        Generate QR Code
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem 
                        onClick={() => handleDeleteCard(card.id)}
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {/* Card Type and Status */}
                  <div className="flex gap-2">
                    <Badge className={getCardTypeColor(card.type)}>
                      {card.type}
                    </Badge>
                    <Badge className={getStatusColor(card.isActive)}>
                      {card.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  {/* Card Details */}
                  <div className="space-y-2 text-sm">
                    {card.type === 'POINTS' && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Points per $1:</span>
                        <span className="font-medium">{card.pointsPerDollar || 1}</span>
                      </div>
                    )}
                    {card.type === 'STAMPS' && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Stamps required:</span>
                        <span className="font-medium">{card.stampsRequired}</span>
                      </div>
                    )}
                    {card.type === 'CASHBACK' && (
                      <div className="flex justify-between">
                        <span className="text-gray-600">Cashback %:</span>
                        <span className="font-medium">{card.cashbackPercentage}%</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-gray-600">Enrolled customers:</span>
                      <span className="font-medium">{card._count?.enrollments || 0}</span>
                    </div>
                  </div>

                  {/* Rewards */}
                  {card.rewards && card.rewards.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-700 mb-1">Rewards:</p>
                      <div className="flex flex-wrap gap-1">
                        {card.rewards.slice(0, 2).map((reward) => (
                          <Badge key={reward.id} variant="outline" className="text-xs">
                            {reward.name}
                          </Badge>
                        ))}
                        {card.rewards.length > 2 && (
                          <Badge variant="outline" className="text-xs">
                            +{card.rewards.length - 2} more
                          </Badge>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2 pt-2">
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1"
                      onClick={() => handleGenerateQR(card)}
                    >
                      <QrCode className="h-4 w-4 mr-1" />
                      QR Code
                    </Button>
                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="flex-1"
                      onClick={() => navigate(`/merchant/cards/${card.id}/edit`)}
                    >
                      <Edit className="h-4 w-4 mr-1" />
                      Edit
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* QR Code Generator Dialog */}
      <Dialog open={showQRGenerator} onOpenChange={setShowQRGenerator}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              Generate QR Code - {selectedCard?.title}
            </DialogTitle>
          </DialogHeader>
          {selectedCard && (
            <QRCodeGenerator 
              loyaltyCard={selectedCard}
              onClose={() => setShowQRGenerator(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default LoyaltyCards;