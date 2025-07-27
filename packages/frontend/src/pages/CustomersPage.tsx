import React, { useState, useEffect } from 'react';
import { Customer, CustomerSearchParams } from '@shared/types/customer';
import { PaginatedResponse } from '@shared/types/common';
import { customerService } from '../services/customer.service';
import { Card, CardHeader, CardBody } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import SearchInput from '../components/ui/SearchInput';

const CustomersPage: React.FC = () => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  });

  const loadCustomers = async (params?: CustomerSearchParams) => {
    try {
      setLoading(true);
      const response: PaginatedResponse<Customer> = await customerService.getCustomers(params);
      setCustomers(response.data);
      setPagination({
        page: response.page,
        limit: response.limit,
        total: response.total,
        totalPages: response.totalPages,
      });
    } catch (error) {
      console.error('Failed to load customers:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadCustomers({
      query: searchQuery,
      pagination: { page: 1, limit: pagination.limit },
    });
  };

  const handlePageChange = (newPage: number) => {
    loadCustomers({
      query: searchQuery,
      pagination: { page: newPage, limit: pagination.limit },
    });
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString();
  };

  const formatPhone = (phone?: string) => {
    if (!phone) return 'N/A';
    return phone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3');
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-gray-600">Manage your customer relationships</p>
        </div>
        <Button>Add Customer</Button>
      </div>

      {/* Search and Filters */}
      <Card>
        <CardBody>
          <div className="space-y-4">
            {/* Search bar */}
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <SearchInput
                  placeholder="Search customers by name, email, or phone..."
                  value={searchQuery}
                  onChange={setSearchQuery}
                  onSearch={(query) => loadCustomers({
                    query,
                    pagination: { page: 1, limit: pagination.limit },
                  })}
                  loading={loading}
                />
              </div>
              <div className="flex gap-2">
                <Button 
                  type="button" 
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    loadCustomers();
                  }}
                >
                  Clear
                </Button>
              </div>
            </div>

            {/* Quick filters */}
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => loadCustomers({ hasAllergies: true, pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-red-100 text-red-800 hover:bg-red-200 transition-colors"
              >
                <span className="mr-1">⚠️</span>
                Has Allergies
              </button>
              <button
                onClick={() => loadCustomers({ preferredContactMethod: 'email', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-blue-100 text-blue-800 hover:bg-blue-200 transition-colors"
              >
                <span className="mr-1">📧</span>
                Email Preferred
              </button>
              <button
                onClick={() => loadCustomers({ preferredContactMethod: 'phone', pagination: { page: 1, limit: pagination.limit } })}
                className="inline-flex items-center px-3 py-1.5 rounded-full text-sm font-medium bg-green-100 text-green-800 hover:bg-green-200 transition-colors"
              >
                <span className="mr-1">📞</span>
                Phone Preferred
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Customer List */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-medium text-gray-900">
              Customer List ({pagination.total} total)
            </h3>
          </div>
        </CardHeader>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-8">
              <LoadingSpinner />
            </div>
          ) : customers.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              No customers found
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="table">
                  <thead className="table-header">
                    <tr>
                      <th className="table-header-cell">Name</th>
                      <th className="table-header-cell">Email</th>
                      <th className="table-header-cell">Phone</th>
                      <th className="table-header-cell">Allergies</th>
                      <th className="table-header-cell">Created</th>
                      <th className="table-header-cell">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="table-body">
                    {customers.map((customer) => (
                      <tr key={customer.id}>
                        <td className="table-cell">
                          <div>
                            <div className="font-medium text-gray-900">
                              {customer.personalInfo.firstName} {customer.personalInfo.lastName}
                            </div>
                            {customer.preferences.preferredContactMethod && (
                              <div className="text-sm text-gray-500">
                                Prefers: {customer.preferences.preferredContactMethod}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="table-cell">{customer.personalInfo.email}</td>
                        <td className="table-cell">{formatPhone(customer.personalInfo.phone)}</td>
                        <td className="table-cell">
                          {customer.allergies.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {customer.allergies.slice(0, 2).map((allergy, index) => (
                                <span
                                  key={index}
                                  className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                    allergy.severity === 'severe'
                                      ? 'bg-red-100 text-red-800'
                                      : allergy.severity === 'moderate'
                                      ? 'bg-yellow-100 text-yellow-800'
                                      : 'bg-blue-100 text-blue-800'
                                  }`}
                                >
                                  {allergy.name}
                                </span>
                              ))}
                              {customer.allergies.length > 2 && (
                                <span className="text-xs text-gray-500">
                                  +{customer.allergies.length - 2} more
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-400">None</span>
                          )}
                        </td>
                        <td className="table-cell">{formatDate(customer.createdAt)}</td>
                        <td className="table-cell">
                          <div className="flex space-x-2">
                            <Button size="sm" variant="outline">
                              View
                            </Button>
                            <Button size="sm" variant="outline">
                              Edit
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-4 p-4">
                {customers.map((customer) => (
                  <div key={customer.id} className="bg-gray-50 rounded-lg p-4">
                    <div className="flex justify-between items-start mb-2">
                      <h4 className="font-medium text-gray-900">
                        {customer.personalInfo.firstName} {customer.personalInfo.lastName}
                      </h4>
                      <div className="flex space-x-2">
                        <Button size="sm" variant="outline">
                          View
                        </Button>
                        <Button size="sm" variant="outline">
                          Edit
                        </Button>
                      </div>
                    </div>
                    <div className="space-y-1 text-sm text-gray-600">
                      <p>{customer.personalInfo.email}</p>
                      <p>{formatPhone(customer.personalInfo.phone)}</p>
                      {customer.allergies.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {customer.allergies.map((allergy, index) => (
                            <span
                              key={index}
                              className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                                allergy.severity === 'severe'
                                  ? 'bg-red-100 text-red-800'
                                  : allergy.severity === 'moderate'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {allergy.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pagination */}
              {pagination.totalPages > 1 && (
                <div className="px-6 py-4 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-gray-700">
                      Showing {(pagination.page - 1) * pagination.limit + 1} to{' '}
                      {Math.min(pagination.page * pagination.limit, pagination.total)} of{' '}
                      {pagination.total} results
                    </div>
                    <div className="flex space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pagination.page === 1}
                        onClick={() => handlePageChange(pagination.page - 1)}
                      >
                        Previous
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pagination.page === pagination.totalPages}
                        onClick={() => handlePageChange(pagination.page + 1)}
                      >
                        Next
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
};

export default CustomersPage;